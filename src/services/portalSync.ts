import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_IDENTITY,
  createInitialPortalState,
} from '../data/defaultPortalData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from '../firebase';
import {
  CategoryIconKey,
  CategoryItem,
  PortalApp,
  PortalState,
  SchoolIdentity,
} from '../types/portal';

const VALID_ICONS = new Set<CategoryIconKey>([
  'folder',
  'clipboard',
  'calendar',
  'users',
  'book',
  'award',
  'layers',
  'database',
  'graduation',
  'file-spreadsheet',
]);

function sanitizeId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  if (cleaned.length >= 1 && cleaned.length <= 128) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now().toString(36)}`.slice(0, 128);
}

function sanitizeIcon(raw: string): CategoryIconKey {
  return VALID_ICONS.has(raw as CategoryIconKey)
    ? (raw as CategoryIconKey)
    : 'folder';
}

function sanitizeIdentity(identity: SchoolIdentity): SchoolIdentity {
  return {
    portalTitle:
      identity.portalTitle.trim().slice(0, 80) || DEFAULT_IDENTITY.portalTitle,
    schoolName:
      identity.schoolName.trim().slice(0, 120) || DEFAULT_IDENTITY.schoolName,
    academicYear:
      identity.academicYear.trim().slice(0, 80) || DEFAULT_IDENTITY.academicYear,
  };
}

function sanitizeHttpUrl(raw: string): string {
  const trimmed = raw.trim().slice(0, 1000);
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`.slice(0, 1000);
}

function sanitizeThumbnail(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 350000) {
    return 'vector:indigo-p5';
  }
  return trimmed;
}

export async function checkIsUserAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) {
    return false;
  }
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.toLowerCase().includes('permission')) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface CloudPortalSnapshot {
  state: PortalState;
  isSeeded: boolean;
}

interface OrderedCategory extends CategoryItem {
  order: number;
}

export function subscribePortalData(
  onData: (snapshot: CloudPortalSnapshot) => void,
  onError: (err: Error) => void,
): () => void {
  const fallback = createInitialPortalState();
  let configLoaded = false;
  let categoriesLoaded = false;
  let appsLoaded = false;

  let hasSeededConfig = false;
  let currentIdentity: SchoolIdentity = { ...fallback.identity };
  let currentCategories: OrderedCategory[] = [];
  let currentApps: PortalApp[] = [];

  const emitIfReady = () => {
    if (!configLoaded || !categoriesLoaded || !appsLoaded) return;

    if (!hasSeededConfig && currentCategories.length === 0 && currentApps.length === 0) {
      onData({
        state: createInitialPortalState(),
        isSeeded: false,
      });
      return;
    }

    const sortedCategories: CategoryItem[] =
      currentCategories.length > 0
        ? [...currentCategories]
            .sort((a, b) => a.order - b.order)
            .map(({ order: _order, ...cat }) => cat)
        : fallback.categories;

    const sortedApps = [...currentApps].sort((a, b) => b.createdAt - a.createdAt);

    onData({
      state: {
        identity: currentIdentity,
        categories: sortedCategories,
        apps: sortedApps,
      },
      isSeeded: hasSeededConfig,
    });
  };

  const unsubConfig = onSnapshot(
    doc(db, 'portalConfig', 'main'),
    (snap) => {
      configLoaded = true;
      if (snap.exists()) {
        hasSeededConfig = true;
        const data = snap.data();
        currentIdentity = {
          portalTitle:
            typeof data.portalTitle === 'string' && data.portalTitle.trim()
              ? data.portalTitle
              : fallback.identity.portalTitle,
          schoolName:
            typeof data.schoolName === 'string' && data.schoolName.trim()
              ? data.schoolName
              : fallback.identity.schoolName,
          academicYear:
            typeof data.academicYear === 'string' && data.academicYear.trim()
              ? data.academicYear
              : fallback.identity.academicYear,
        };
      } else {
        hasSeededConfig = false;
        currentIdentity = { ...fallback.identity };
      }
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, 'portalConfig/main');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  const unsubCategories = onSnapshot(
    query(collection(db, 'categories'), where('isPublic', '==', true)),
    (snap) => {
      categoriesLoaded = true;
      currentCategories = snap.docs.map((d, idx) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          name: typeof data.name === 'string' ? data.name : 'Kategori',
          icon: sanitizeIcon(typeof data.icon === 'string' ? data.icon : 'folder'),
          isDefault: Boolean(data.isDefault),
          order: typeof data.order === 'number' ? data.order : idx,
        };
      });
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'categories');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  const unsubApps = onSnapshot(
    query(collection(db, 'apps'), where('isPublic', '==', true)),
    (snap) => {
      appsLoaded = true;
      currentApps = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          name: typeof data.name === 'string' ? data.name : 'Aplikasi',
          url: typeof data.url === 'string' ? data.url : 'https://',
          categoryId:
            typeof data.categoryId === 'string'
              ? data.categoryId
              : 'cat-administrasi',
          description: typeof data.description === 'string' ? data.description : '',
          thumbnail:
            typeof data.thumbnail === 'string' && data.thumbnail
              ? data.thumbnail
              : 'vector:indigo-p5',
          createdAt:
            typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
          updatedAt:
            typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
        };
      });
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'apps');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );

  return () => {
    unsubConfig();
    unsubCategories();
    unsubApps();
  };
}

export async function seedPortalStateCloud(state: PortalState): Promise<void> {
  const path = 'portalConfig/main';
  try {
    const batch = writeBatch(db);
    const cleanIdentity = sanitizeIdentity(state.identity);
    batch.set(doc(db, 'portalConfig', 'main'), {
      portalTitle: cleanIdentity.portalTitle,
      schoolName: cleanIdentity.schoolName,
      academicYear: cleanIdentity.academicYear,
      updatedAt: serverTimestamp(),
    });

    const validCatIds = new Set<string>();
    state.categories.forEach((cat, idx) => {
      const catId = sanitizeId(cat.id, 'cat');
      validCatIds.add(catId);
      batch.set(doc(db, 'categories', catId), {
        id: catId,
        name: cat.name.trim().slice(0, 60) || 'Kategori',
        icon: sanitizeIcon(cat.icon),
        isDefault: Boolean(cat.isDefault),
        isPublic: true,
        order: idx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const fallbackCatId = Array.from(validCatIds)[0] ?? 'cat-administrasi';

    state.apps.forEach((app) => {
      const appId = sanitizeId(app.id, 'app');
      const rawCat = sanitizeId(app.categoryId, 'cat');
      const safeCatId = validCatIds.has(rawCat) ? rawCat : fallbackCatId;
      batch.set(doc(db, 'apps', appId), {
        id: appId,
        name: app.name.trim().slice(0, 100) || 'Aplikasi',
        url: sanitizeHttpUrl(app.url),
        categoryId: safeCatId,
        description: app.description.trim().slice(0, 400),
        thumbnail: sanitizeThumbnail(app.thumbnail),
        isPublic: true,
        createdAt: Math.max(1, Math.round(app.createdAt || Date.now())),
        updatedAt: Math.max(1, Math.round(app.updatedAt || Date.now())),
        serverUpdatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePortalIdentityCloud(
  identity: SchoolIdentity,
): Promise<void> {
  const path = 'portalConfig/main';
  const clean = sanitizeIdentity(identity);
  try {
    await setDoc(doc(db, 'portalConfig', 'main'), {
      portalTitle: clean.portalTitle,
      schoolName: clean.schoolName,
      academicYear: clean.academicYear,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertAppCloud(params: {
  app: PortalApp;
  isEdit: boolean;
  newCategory?: { item: CategoryItem; order: number };
}): Promise<void> {
  const { app, isEdit, newCategory } = params;
  const appId = sanitizeId(app.id, 'app');
  const categoryId = sanitizeId(app.categoryId, 'cat');
  const path = `apps/${appId}`;

  try {
    if (newCategory) {
      const batch = writeBatch(db);
      const newCatId = sanitizeId(newCategory.item.id, 'cat');
      batch.set(doc(db, 'categories', newCatId), {
        id: newCatId,
        name: newCategory.item.name.trim().slice(0, 60) || 'Kategori Baru',
        icon: sanitizeIcon(newCategory.item.icon),
        isDefault: Boolean(newCategory.item.isDefault),
        isPublic: true,
        order: Math.max(0, Math.min(10000, Math.round(newCategory.order))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isEdit) {
        batch.update(doc(db, 'apps', appId), {
          name: app.name.trim().slice(0, 100) || 'Aplikasi',
          url: sanitizeHttpUrl(app.url),
          categoryId: newCatId,
          description: app.description.trim().slice(0, 400),
          thumbnail: sanitizeThumbnail(app.thumbnail),
          updatedAt: Math.max(1, Math.round(app.updatedAt)),
          serverUpdatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'apps', appId), {
          id: appId,
          name: app.name.trim().slice(0, 100) || 'Aplikasi',
          url: sanitizeHttpUrl(app.url),
          categoryId: newCatId,
          description: app.description.trim().slice(0, 400),
          thumbnail: sanitizeThumbnail(app.thumbnail),
          isPublic: true,
          createdAt: Math.max(1, Math.round(app.createdAt)),
          updatedAt: Math.max(1, Math.round(app.updatedAt)),
          serverUpdatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return;
    }

    if (isEdit) {
      await updateDoc(doc(db, 'apps', appId), {
        name: app.name.trim().slice(0, 100) || 'Aplikasi',
        url: sanitizeHttpUrl(app.url),
        categoryId,
        description: app.description.trim().slice(0, 400),
        thumbnail: sanitizeThumbnail(app.thumbnail),
        updatedAt: Math.max(1, Math.round(app.updatedAt)),
        serverUpdatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'apps', appId), {
        id: appId,
        name: app.name.trim().slice(0, 100) || 'Aplikasi',
        url: sanitizeHttpUrl(app.url),
        categoryId,
        description: app.description.trim().slice(0, 400),
        thumbnail: sanitizeThumbnail(app.thumbnail),
        isPublic: true,
        createdAt: Math.max(1, Math.round(app.createdAt)),
        updatedAt: Math.max(1, Math.round(app.updatedAt)),
        serverUpdatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isEdit ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

export async function deleteAppCloud(appId: string): Promise<void> {
  const safeId = sanitizeId(appId, 'app');
  const path = `apps/${safeId}`;
  try {
    await deleteDoc(doc(db, 'apps', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addCategoryCloud(
  category: CategoryItem,
  order: number,
): Promise<void> {
  const catId = sanitizeId(category.id, 'cat');
  const path = `categories/${catId}`;
  try {
    await setDoc(doc(db, 'categories', catId), {
      id: catId,
      name: category.name.trim().slice(0, 60) || 'Kategori',
      icon: sanitizeIcon(category.icon),
      isDefault: Boolean(category.isDefault),
      isPublic: true,
      order: Math.max(0, Math.min(10000, Math.round(order))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameCategoryCloud(
  categoryId: string,
  nextName: string,
): Promise<void> {
  const catId = sanitizeId(categoryId, 'cat');
  const path = `categories/${catId}`;
  try {
    await updateDoc(doc(db, 'categories', catId), {
      name: nextName.trim().slice(0, 60) || 'Kategori',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategoryAndReassignCloud(
  categoryId: string,
  fallbackCategoryId: string,
  affectedApps: PortalApp[],
): Promise<void> {
  const catId = sanitizeId(categoryId, 'cat');
  const fallbackId = sanitizeId(fallbackCategoryId, 'cat');
  const path = `categories/${catId}`;
  try {
    const batch = writeBatch(db);
    const now = Date.now();
    for (const app of affectedApps) {
      const appId = sanitizeId(app.id, 'app');
      batch.update(doc(db, 'apps', appId), {
        categoryId: fallbackId,
        updatedAt: now,
        serverUpdatedAt: serverTimestamp(),
      });
    }
    batch.delete(doc(db, 'categories', catId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replacePortalStateCloud(
  nextState: PortalState,
  previousCategoryIds: string[],
  previousAppIds: string[],
): Promise<void> {
  const path = 'portalConfig/main';
  try {
    const batch = writeBatch(db);
    const nextCatIds = new Set(nextState.categories.map((c) => sanitizeId(c.id, 'cat')));
    const nextAppIds = new Set(nextState.apps.map((a) => sanitizeId(a.id, 'app')));

    for (const oldAppId of previousAppIds) {
      const safeOldAppId = sanitizeId(oldAppId, 'app');
      if (!nextAppIds.has(safeOldAppId)) {
        batch.delete(doc(db, 'apps', safeOldAppId));
      }
    }

    for (const oldCatId of previousCategoryIds) {
      const safeOldCatId = sanitizeId(oldCatId, 'cat');
      if (!nextCatIds.has(safeOldCatId)) {
        batch.delete(doc(db, 'categories', safeOldCatId));
      }
    }

    const cleanIdentity = sanitizeIdentity(nextState.identity);
    batch.set(doc(db, 'portalConfig', 'main'), {
      portalTitle: cleanIdentity.portalTitle,
      schoolName: cleanIdentity.schoolName,
      academicYear: cleanIdentity.academicYear,
      updatedAt: serverTimestamp(),
    });

    const validCatIds = new Set<string>();
    nextState.categories.forEach((cat, idx) => {
      const catId = sanitizeId(cat.id, 'cat');
      validCatIds.add(catId);
      batch.set(doc(db, 'categories', catId), {
        id: catId,
        name: cat.name.trim().slice(0, 60) || 'Kategori',
        icon: sanitizeIcon(cat.icon),
        isDefault: Boolean(cat.isDefault),
        isPublic: true,
        order: idx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const fallbackCatId = Array.from(validCatIds)[0] ?? 'cat-administrasi';

    nextState.apps.forEach((app) => {
      const appId = sanitizeId(app.id, 'app');
      const rawCat = sanitizeId(app.categoryId, 'cat');
      const safeCatId = validCatIds.has(rawCat) ? rawCat : fallbackCatId;
      batch.set(doc(db, 'apps', appId), {
        id: appId,
        name: app.name.trim().slice(0, 100) || 'Aplikasi',
        url: sanitizeHttpUrl(app.url),
        categoryId: safeCatId,
        description: app.description.trim().slice(0, 400),
        thumbnail: sanitizeThumbnail(app.thumbnail),
        isPublic: true,
        createdAt: Math.max(1, Math.round(app.createdAt || Date.now())),
        updatedAt: Math.max(1, Math.round(app.updatedAt || Date.now())),
        serverUpdatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
