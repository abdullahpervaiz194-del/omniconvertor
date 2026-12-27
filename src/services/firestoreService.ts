import {
  db,
  auth,
  storage,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  deleteDoc,
  increment,
  ref,
  uploadBytes,
  getDownloadURL,
  type Unsubscribe,
} from '../lib/firebase';
import {
  UserProfile,
  ConversionHistoryItem,
  PaymentRequest,
  OperationType,
  FirestoreErrorInfo,
} from '../types/firestore';
import {
  PlanTier,
  computeExpiryIso,
  inferTierFromPlan,
} from '../config/plans';

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Local Storage Fallback Helpers (for offline / demo sessions when Firebase Auth provider is unconfigured)
const LOCAL_REQUESTS_KEY = 'omni_local_payment_requests';
const LOCAL_HISTORY_PREFIX = 'omni_local_history_';
const LOCAL_PROFILE_PREFIX = 'omni_local_profile_';

function getLocalPaymentRequests(): PaymentRequest[] {
  try {
    const raw = localStorage.getItem(LOCAL_REQUESTS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn(e);
  }
  return [];
}

function saveLocalPaymentRequests(requests: PaymentRequest[], silent: boolean = false) {
  try {
    localStorage.setItem(LOCAL_REQUESTS_KEY, JSON.stringify(requests));
    if (!silent) {
      window.dispatchEvent(new CustomEvent('omni_payments_updated', { detail: requests }));
    }
  } catch (e) {
    console.warn(e);
  }
}

function mergePaymentRequests(
  localItems: PaymentRequest[],
  cloudItems: PaymentRequest[]
): PaymentRequest[] {
  const mergedMap = new Map<string, PaymentRequest>();
  for (const item of localItems) {
    mergedMap.set(item.id, item);
  }
  for (const cloud of cloudItems) {
    const existing = mergedMap.get(cloud.id);
    if (!existing) {
      mergedMap.set(cloud.id, cloud);
      continue;
    }
    // Prefer cloud record unless local record has a strictly newer updatedAt timestamp
    const cloudTime = new Date(cloud.updatedAt || cloud.createdAt || 0).getTime();
    const localTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
    mergedMap.set(cloud.id, cloudTime >= localTime ? cloud : existing);
  }
  return Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

// 1. User Profile Management
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  if (!db) {
    try {
      const raw = localStorage.getItem(LOCAL_PROFILE_PREFIX + uid);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }
  try {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (userDoc.exists()) {
      const data = userDoc.data() as UserProfile;
      try {
        localStorage.setItem(LOCAL_PROFILE_PREFIX + uid, JSON.stringify(data));
      } catch (e) {}
      return data;
    }
  } catch (error) {
    console.warn('[Firestore] getUserProfile network fallback:', error);
  }

  // Fallback to local storage
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_PREFIX + uid);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return null;
}

export async function syncUserProfile(
  uid: string,
  email: string,
  displayName?: string | null,
  photoURL?: string | null
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const now = new Date().toISOString();

  const profileData: UserProfile = {
    uid,
    email,
    displayName: displayName || email.split('@')[0] || 'User',
    photoURL: photoURL || '',
    isPro: false,
    proPlan: 'Free Tier',
    proTier: 'free',
    proExpiresAt: null,
    totalConversions: 0,
    cycleConversions: 0,
    createdAt: now,
    updatedAt: now,
  };

  // Always maintain local copy
  try {
    const existingRaw = localStorage.getItem(LOCAL_PROFILE_PREFIX + uid);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw) as UserProfile;
      profileData.isPro = existing.isPro ?? false;
      profileData.proPlan = existing.proPlan ?? 'Free Tier';
      profileData.proTier = existing.proTier ?? (existing.isPro ? inferTierFromPlan(undefined, existing.proPlan) : 'free');
      profileData.proExpiresAt = existing.proExpiresAt ?? null;
      profileData.totalConversions = existing.totalConversions ?? 0;
      profileData.cycleConversions = existing.cycleConversions ?? 0;
      profileData.createdAt = existing.createdAt ?? now;
    }
    localStorage.setItem(LOCAL_PROFILE_PREFIX + uid, JSON.stringify(profileData));
  } catch (e) {}

  if (!db) {
    return profileData;
  }

  try {
    const userRef = doc(db, 'users', uid);
    const existingDoc = await getDoc(userRef);

    if (!existingDoc.exists()) {
      await setDoc(userRef, profileData);
      return profileData;
    } else {
      const data = existingDoc.data() as UserProfile;
      const updates: Partial<UserProfile> = {
        updatedAt: now,
      };
      if (displayName && displayName !== data.displayName) {
        updates.displayName = displayName;
      }
      if (photoURL && photoURL !== data.photoURL) {
        updates.photoURL = photoURL;
      }
      if (email && email !== data.email) {
        updates.email = email;
      }
      if (Object.keys(updates).length > 1) {
        await updateDoc(userRef, updates);
        const merged = { ...data, ...updates };
        try {
          localStorage.setItem(LOCAL_PROFILE_PREFIX + uid, JSON.stringify(merged));
        } catch (e) {}
        return merged;
      }
      try {
        localStorage.setItem(LOCAL_PROFILE_PREFIX + uid, JSON.stringify(data));
      } catch (e) {}
      return data;
    }
  } catch (error) {
    console.warn('[Firestore] syncUserProfile cloud sync warning:', error);
    return profileData;
  }
}

export async function updateUserProStatus(
  uid: string,
  isPro: boolean,
  proPlan: string = isPro ? 'Pro Lifetime Access' : 'Free Tier',
  proTier?: PlanTier,
  proExpiresAt?: string | null,
  resetCycleCount: boolean = false
): Promise<void> {
  const now = new Date().toISOString();
  const resolvedTier: PlanTier = !isPro
    ? 'free'
    : proTier || inferTierFromPlan(undefined, proPlan);
  const resolvedExpiry: string | null = !isPro
    ? null
    : proExpiresAt !== undefined
    ? proExpiresAt
    : computeExpiryIso(resolvedTier);

  // Update local storage immediately
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_PREFIX + uid);
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.isPro = isPro;
      parsed.proPlan = proPlan;
      parsed.proTier = resolvedTier;
      parsed.proExpiresAt = resolvedExpiry;
      if (resetCycleCount) parsed.cycleConversions = 0;
      parsed.updatedAt = now;
      localStorage.setItem(LOCAL_PROFILE_PREFIX + uid, JSON.stringify(parsed));
    }
    const demoUserRaw = localStorage.getItem('omni_demo_user');
    if (demoUserRaw) {
      const demo = JSON.parse(demoUserRaw);
      if (demo.uid === uid) {
        demo.isPro = isPro;
        demo.proPlan = proPlan;
        demo.proTier = resolvedTier;
        demo.proExpiresAt = resolvedExpiry;
        if (resetCycleCount) demo.cycleConversions = 0;
        localStorage.setItem('omni_demo_user', JSON.stringify(demo));
      }
    }
  } catch (e) {
    console.warn(e);
  }

  // Update Cloud Firestore
  if (!db) return;
  try {
    const userRef = doc(db, 'users', uid);
    const existingDoc = await getDoc(userRef);
    const patch: Record<string, unknown> = {
      isPro,
      proPlan,
      proTier: resolvedTier,
      proExpiresAt: resolvedExpiry,
      updatedAt: now,
    };
    if (resetCycleCount) {
      patch.cycleConversions = 0;
    }
    if (existingDoc.exists()) {
      await updateDoc(userRef, patch);
    } else {
      await setDoc(userRef, {
        uid,
        email: '',
        ...patch,
        totalConversions: 0,
        cycleConversions: 0,
        createdAt: now,
      });
    }
  } catch (error) {
    console.warn('[Firestore] updateUserProStatus cloud write warning:', error);
  }
}

/**
 * Increments a user's conversion counters (totalConversions + cycleConversions) without writing cloud history.
 * Used for Free Tier accounts to enforce the per-account 10-file limit reliably across devices.
 */
export async function incrementUserConversionCount(userId: string): Promise<void> {
  const now = new Date().toISOString();

  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_PREFIX + userId);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile;
      parsed.totalConversions = (parsed.totalConversions ?? 0) + 1;
      parsed.cycleConversions = (parsed.cycleConversions ?? 0) + 1;
      parsed.updatedAt = now;
      localStorage.setItem(LOCAL_PROFILE_PREFIX + userId, JSON.stringify(parsed));
    }
  } catch (e) {}

  if (!db) return;
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      totalConversions: increment(1),
      cycleConversions: increment(1),
      updatedAt: now,
    });
  } catch (error) {
    console.warn('[Firestore] incrementUserConversionCount warning:', error);
  }
}

// 2. Conversion History Logging
export async function addConversionHistory(
  userId: string,
  historyData: Omit<ConversionHistoryItem, 'id' | 'userId' | 'createdAt'>
): Promise<ConversionHistoryItem> {
  const historyId = `conv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `users/${userId}/history/${historyId}`;
  const now = new Date().toISOString();

  const historyItem: ConversionHistoryItem = {
    ...historyData,
    id: historyId,
    userId,
    createdAt: now,
  };

  // Local update
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_PREFIX + userId);
    const items: ConversionHistoryItem[] = raw ? JSON.parse(raw) : [];
    items.unshift(historyItem);
    localStorage.setItem(LOCAL_HISTORY_PREFIX + userId, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('omni_history_updated', { detail: items }));
  } catch (e) {
    console.warn(e);
  }

  // Local profile counter update
  try {
    const profRaw = localStorage.getItem(LOCAL_PROFILE_PREFIX + userId);
    if (profRaw) {
      const parsed = JSON.parse(profRaw) as UserProfile;
      parsed.totalConversions = (parsed.totalConversions ?? 0) + 1;
      parsed.cycleConversions = (parsed.cycleConversions ?? 0) + 1;
      parsed.updatedAt = now;
      localStorage.setItem(LOCAL_PROFILE_PREFIX + userId, JSON.stringify(parsed));
    }
  } catch (e) {}

  // Cloud Firestore update
  if (!db) return historyItem;
  try {
    const historyRef = doc(db, 'users', userId, 'history', historyId);
    await setDoc(historyRef, historyItem);

    // Increment user's conversion counters
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      totalConversions: increment(1),
      cycleConversions: increment(1),
      updatedAt: now,
    }).catch(() => {});
  } catch (error) {
    console.warn('[Firestore] addConversionHistory cloud warning:', error);
  }

  return historyItem;
}

export function subscribeToUserHistory(
  userId: string,
  onUpdate: (items: ConversionHistoryItem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${userId}/history`;

  const loadLocal = () => {
    try {
      const raw = localStorage.getItem(LOCAL_HISTORY_PREFIX + userId);
      const items: ConversionHistoryItem[] = raw ? JSON.parse(raw) : [];
      if (items.length > 0) onUpdate(items);
    } catch (e) {}
  };
  loadLocal();

  if (!db) {
    const handleUpdate = () => loadLocal();
    window.addEventListener('omni_history_updated', handleUpdate);
    return () => {
      window.removeEventListener('omni_history_updated', handleUpdate);
    };
  }

  const historyQuery = query(
    collection(db, 'users', userId, 'history'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    historyQuery,
    (snapshot) => {
      const items: ConversionHistoryItem[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as ConversionHistoryItem);
      });
      onUpdate(items);
      try {
        localStorage.setItem(LOCAL_HISTORY_PREFIX + userId, JSON.stringify(items));
      } catch (e) {}
    },
    (error) => {
      loadLocal();
    }
  );
}

export function subscribeToUserProfile(
  userId: string,
  onUpdate: (profile: UserProfile | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${userId}`;

  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_PREFIX + userId);
    if (raw) onUpdate(JSON.parse(raw));
  } catch (e) {}

  if (!db) {
    return () => {};
  }

  const userRef = doc(db, 'users', userId);

  return onSnapshot(
    userRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as UserProfile;
        onUpdate(data);
        try {
          localStorage.setItem(LOCAL_PROFILE_PREFIX + userId, JSON.stringify(data));
        } catch (e) {}
      }
    },
    (error) => {
      try {
        const raw = localStorage.getItem(LOCAL_PROFILE_PREFIX + userId);
        if (raw) onUpdate(JSON.parse(raw));
      } catch (e) {}
    }
  );
}

export async function deleteConversionHistoryItem(
  userId: string,
  historyId: string
): Promise<void> {
  const path = `users/${userId}/history/${historyId}`;

  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_PREFIX + userId);
    if (raw) {
      const items: ConversionHistoryItem[] = JSON.parse(raw);
      const filtered = items.filter((i) => i.id !== historyId);
      localStorage.setItem(LOCAL_HISTORY_PREFIX + userId, JSON.stringify(filtered));
      window.dispatchEvent(new CustomEvent('omni_history_updated', { detail: filtered }));
    }
  } catch (e) {}

  if (!db) return;
  try {
    const historyRef = doc(db, 'users', userId, 'history', historyId);
    await deleteDoc(historyRef);
  } catch (error) {
    console.warn('[Firestore] deleteConversionHistoryItem cloud warning:', error);
  }
}

// 3. Payment Screenshot & Proof Management

/**
 * Compresses an image file on the client using HTML5 Canvas to a lightweight, crisp JPEG (~40-60KB)
 * for instant uploads and sub-second transmission without exceeding Firestore or localStorage limits.
 */
async function compressImageToDataUrl(file: File | Blob, maxWidth = 800, quality = 0.65): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxWidth) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(compressedDataUrl);
        } else {
          resolve(e.target?.result as string);
        }
      };
      img.onerror = () => {
        resolve(e.target?.result as string);
      };
      img.src = e.target?.result as string;
    };
    reader.onerror = () => {
      resolve('');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a payment proof screenshot to Firebase Storage with instant client compression
 * and fast 3.5s timeout fallback to avoid long loading or hanging.
 */
export async function uploadPaymentScreenshot(
  userId: string,
  file: File | Blob,
  fileName: string = 'receipt.png'
): Promise<{ downloadUrl: string; storagePath: string }> {
  const timestamp = Date.now();
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `payments/${userId}/${timestamp}_${safeName}`;

  // 1. Immediately compress client-side to ensure small footprint (~40-60KB)
  const compressedDataUrl = await compressImageToDataUrl(file);

  // If no Firebase Auth currentUser or user is in demo mode, resolve immediately
  if (!auth.currentUser) {
    return {
      downloadUrl: compressedDataUrl,
      storagePath: `fallback_inline_${timestamp}_${safeName}`,
    };
  }

  // 2. Try Firebase Storage with a 3.5-second timeout race
  try {
    const uploadPromise = (async () => {
      const storageReference = ref(storage, storagePath);
      const snapshot = await uploadBytes(storageReference, file, {
        contentType: file.type || 'image/jpeg',
        customMetadata: {
          userId,
          uploadedAt: new Date().toISOString(),
        },
      });
      const downloadUrl = await getDownloadURL(snapshot.ref);
      return { downloadUrl, storagePath };
    })();

    const timeoutPromise = new Promise<{ downloadUrl: string; storagePath: string }>((_, reject) =>
      setTimeout(() => reject(new Error('Firebase Storage timeout')), 3500)
    );

    return await Promise.race([uploadPromise, timeoutPromise]);
  } catch (storageError) {
    console.warn('[Payment Upload] Using optimized high-speed inline screenshot:', storageError);
    return {
      downloadUrl: compressedDataUrl,
      storagePath: `fallback_inline_${timestamp}_${safeName}`,
    };
  }
}

/**
 * Submits a new payment request for manual approval.
 * Writes to both LocalStorage (for instant feedback) and Cloud Firestore (so Admin receives it across accounts).
 */
export async function submitPaymentRequest(
  paymentData: Omit<PaymentRequest, 'id' | 'createdAt' | 'updatedAt' | 'status'>
): Promise<PaymentRequest> {
  const requestId = `pay_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const path = `paymentRequests/${requestId}`;
  const now = new Date().toISOString();

  // Explicitly sanitize all properties to prevent undefined values from crashing Firestore setDoc
  const newRequest: PaymentRequest = {
    id: requestId,
    userId: String(paymentData.userId || ''),
    userEmail: String(paymentData.userEmail || ''),
    userName: String(paymentData.userName || 'Member'),
    planId: String(paymentData.planId || 'pro_lifetime'),
    planName: String(paymentData.planName || 'Pro Lifetime Access'),
    amount: Number(paymentData.amount) || 49,
    currency: String(paymentData.currency || 'USD'),
    paymentMethod: String(paymentData.paymentMethod || 'bank_transfer'),
    transactionId: String(paymentData.transactionId || `TX-${Date.now().toString().slice(-6)}`),
    screenshotUrl: String(paymentData.screenshotUrl || ''),
    storagePath: String(paymentData.storagePath || ''),
    notes: String(paymentData.notes || ''),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  // 1. Always save to LocalStorage immediately
  try {
    const list = getLocalPaymentRequests();
    const existingIndex = list.findIndex(r => r.id === requestId);
    if (existingIndex >= 0) {
      list[existingIndex] = newRequest;
    } else {
      list.unshift(newRequest);
    }
    saveLocalPaymentRequests(list);
  } catch (e) {
    console.warn('[LocalStorage] save payment request warning:', e);
  }

  // 2. Always publish to Cloud Firestore so the Admin receives it in real-time
  if (!db) return newRequest;
  try {
    const requestRef = doc(db, 'paymentRequests', requestId);
    await setDoc(requestRef, newRequest);
  } catch (error) {
    console.warn('[Firestore] submitPaymentRequest cloud write error:', error);
  }

  return newRequest;
}

/**
 * Direct one-off fetch for payment requests from Cloud Firestore (for Admin manual refresh).
 */
export async function fetchPaymentRequestsDirect(): Promise<PaymentRequest[]> {
  if (!db) {
    return getLocalPaymentRequests();
  }
  try {
    const q = query(
      collection(db, 'paymentRequests'),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    const items: PaymentRequest[] = [];
    snapshot.forEach((docSnap) => {
      items.push(docSnap.data() as PaymentRequest);
    });

    const localAll = getLocalPaymentRequests();
    const combined = mergePaymentRequests(localAll, items);

    saveLocalPaymentRequests(combined, true);
    return combined;
  } catch (error) {
    console.warn('[Firestore] fetchPaymentRequestsDirect warning:', error);
    return getLocalPaymentRequests();
  }
}

/**
 * Direct one-off fetch for a single user's payment requests from Cloud Firestore (no composite index needed).
 */
export async function fetchUserPaymentRequestsDirect(userId: string): Promise<PaymentRequest[]> {
  const localUser = getLocalPaymentRequests().filter((r) => r.userId === userId);
  if (!db) {
    return localUser;
  }
  try {
    const q = query(
      collection(db, 'paymentRequests'),
      where('userId', '==', userId)
    );
    const snapshot = await getDocs(q);
    const cloudItems: PaymentRequest[] = [];
    snapshot.forEach((docSnap) => {
      cloudItems.push(docSnap.data() as PaymentRequest);
    });

    const combined = mergePaymentRequests(localUser, cloudItems);
    // Sync merged user records back into local cache silently
    const otherUsers = getLocalPaymentRequests().filter((r) => r.userId !== userId);
    saveLocalPaymentRequests([...combined, ...otherUsers], true);
    return combined;
  } catch (error) {
    console.warn('[Firestore] fetchUserPaymentRequestsDirect warning:', error);
    return localUser;
  }
}

/**
 * Subscribes to payment requests for a single user in real-time from Cloud Firestore.
 * Uses a single-field where() query (sorted client-side) so no manual composite index is required.
 */
export function subscribeToUserPaymentRequests(
  userId: string,
  onUpdate: (items: PaymentRequest[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  // Instant local load
  const loadUserRequests = () => {
    const all = getLocalPaymentRequests();
    const userFiltered = all
      .filter((r) => r.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    onUpdate(userFiltered);
  };
  loadUserRequests();

  const handleUpdate = () => loadUserRequests();
  window.addEventListener('omni_payments_updated', handleUpdate);

  if (!db) {
    return () => {
      window.removeEventListener('omni_payments_updated', handleUpdate);
    };
  }

  // IMPORTANT: Do NOT add orderBy('createdAt') alongside where('userId') without a Firestore composite index.
  // Sorting in JS guarantees real-time snapshot updates work on every Firebase project out of the box.
  const q = query(
    collection(db, 'paymentRequests'),
    where('userId', '==', userId)
  );

  const firestoreUnsub = onSnapshot(
    q,
    (snapshot) => {
      const items: PaymentRequest[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as PaymentRequest);
      });

      const localAll = getLocalPaymentRequests();
      const localUser = localAll.filter((r) => r.userId === userId);
      const otherUsers = localAll.filter((r) => r.userId !== userId);
      const combined = mergePaymentRequests(localUser, items);

      saveLocalPaymentRequests([...combined, ...otherUsers], true);
      onUpdate(combined);
    },
    (error) => {
      console.warn('[Firestore] user payment request listener fallback:', error?.message);
      loadUserRequests();
      if (onError && error instanceof Error) onError(error);
    }
  );

  return () => {
    window.removeEventListener('omni_payments_updated', handleUpdate);
    firestoreUnsub();
  };
}

/**
 * Subscribes to all payment requests in real-time (for Admin Panel) from Cloud Firestore.
 */
export function subscribeToAllPaymentRequests(
  onUpdate: (items: PaymentRequest[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = 'paymentRequests';

  // Instant initial load from local cache
  const loadAllRequests = () => {
    const all = getLocalPaymentRequests();
    if (all.length > 0) onUpdate(all);
  };
  loadAllRequests();

  const handleLocalUpdate = () => loadAllRequests();
  window.addEventListener('omni_payments_updated', handleLocalUpdate);

  if (!db) {
    return () => {
      window.removeEventListener('omni_payments_updated', handleLocalUpdate);
    };
  }

  const q = query(
    collection(db, 'paymentRequests'),
    orderBy('createdAt', 'desc')
  );

  const firestoreUnsub = onSnapshot(
    q,
    (snapshot) => {
      const items: PaymentRequest[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as PaymentRequest);
      });

      // Merge Cloud Firestore records with any LocalStorage records
      const localAll = getLocalPaymentRequests();
      const combined = mergePaymentRequests(localAll, items);

      onUpdate(combined);
      saveLocalPaymentRequests(combined, true);
    },
    (error) => {
      console.warn('[Firestore] admin payment requests listener fallback:', error?.message);
      loadAllRequests();
      if (onError && error instanceof Error) onError(error);
    }
  );

  return () => {
    window.removeEventListener('omni_payments_updated', handleLocalUpdate);
    firestoreUnsub();
  };
}

/**
 * Approves a payment screenshot request and automatically activates isPro: true on the target user's profile.
 */
export async function approvePaymentRequest(
  requestId: string,
  targetUserId: string,
  planName: string,
  adminIdentifier: string = 'admin',
  planId?: string
): Promise<void> {
  const now = new Date().toISOString();
  const resolvedTier = inferTierFromPlan(planId, planName);
  const expiresAt = computeExpiryIso(resolvedTier);

  // 1. Update Cloud Firestore FIRST if online so we catch rule/auth failures instead of faking success
  if (db && auth.currentUser) {
    try {
      const reqRef = doc(db, 'paymentRequests', requestId);
      await updateDoc(reqRef, {
        status: 'approved',
        rejectionReason: '',
        approvedBy: adminIdentifier,
        updatedAt: now,
      });
    } catch (error: any) {
      if (error?.code === 'permission-denied') {
        throw new Error(
          'Firestore denied updating this payment request (permission-denied). Make sure you signed in with the verified admin account and published firestore.rules.'
        );
      }
      console.warn('[Firestore] approvePaymentRequest cloud update warning:', error);
    }
  }

  // 2. Activate Pro tier + expiry on target user profile
  await updateUserProStatus(
    targetUserId,
    true,
    planName || (resolvedTier === 'pro_lifetime' ? 'Pro Lifetime Access ($49)' : 'Pro Monthly ($9)'),
    resolvedTier,
    expiresAt,
    true
  );

  // 3. Update LocalStorage cache immediately
  try {
    const all = getLocalPaymentRequests();
    const target = all.find((r) => r.id === requestId);
    if (target) {
      target.status = 'approved';
      target.rejectionReason = '';
      target.approvedBy = adminIdentifier;
      target.updatedAt = now;
      saveLocalPaymentRequests(all);
    }
  } catch (e) {}
}

/**
 * Rejects a payment screenshot request with a reason shown directly to the submitting user.
 */
export async function rejectPaymentRequest(
  requestId: string,
  rejectionReason: string,
  adminIdentifier: string = 'admin'
): Promise<void> {
  const now = new Date().toISOString();
  const cleanReason = rejectionReason.trim() || 'Payment could not be verified.';

  // 1. Update Cloud Firestore FIRST if online
  if (db && auth.currentUser) {
    try {
      const reqRef = doc(db, 'paymentRequests', requestId);
      await updateDoc(reqRef, {
        status: 'rejected',
        rejectionReason: cleanReason,
        approvedBy: adminIdentifier,
        updatedAt: now,
      });
    } catch (error: any) {
      if (error?.code === 'permission-denied') {
        throw new Error(
          'Firestore denied rejecting this payment request (permission-denied). Make sure you signed in with the verified admin account and published firestore.rules.'
        );
      }
      console.warn('[Firestore] rejectPaymentRequest cloud update warning:', error);
    }
  }

  // 2. Update LocalStorage cache immediately
  try {
    const all = getLocalPaymentRequests();
    const target = all.find((r) => r.id === requestId);
    if (target) {
      target.status = 'rejected';
      target.rejectionReason = cleanReason;
      target.approvedBy = adminIdentifier;
      target.updatedAt = now;
      saveLocalPaymentRequests(all);
    }
  } catch (e) {}
}
