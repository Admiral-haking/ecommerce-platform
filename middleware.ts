import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify, type JWTPayload } from 'jose';

type Role = 'admin' | 'manager' | 'staff' | 'customer';
type Perm =
  | 'users:read'
  | 'users:write'
  | 'media:read'
  | 'media:write'
  | 'media:read:all'
  | 'products:read'
  | 'products:write'
  | 'orders:read'
  | 'orders:write'
  | 'promotions:write'
  | 'catalog:publish';

const rolePerms: Record<Role, Perm[]> = {
  admin: [
    'users:read',
    'users:write',
    'media:read',
    'media:write',
    'media:read:all',
    'products:read',
    'products:write',
    'orders:read',
    'orders:write',
    'promotions:write',
    'catalog:publish',
  ],
  manager: [
    'users:read',
    'media:read',
    'media:write',
    'media:read:all',
    'products:read',
    'products:write',
    'orders:read',
    'orders:write',
    'promotions:write',
    'catalog:publish',
  ],
  staff: ['media:read', 'media:write', 'products:read', 'orders:read'],
  customer: ['media:read', 'orders:read', 'orders:write'],
};

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not set');
}

const secretKey = new TextEncoder().encode(JWT_SECRET);

interface AuthPayload extends JWTPayload {
  sub?: string;
  phone?: string;
  roles?: Role[];
  permissions?: Perm[];
}

const PUBLIC_WRITE_PATHS = new Set(['/api/offers/apply', '/api/transport/quote']);

function hasPerm(roles: Role[], needed: Perm, tokenPerms: Perm[]): boolean {
  return roles.some((role) => rolePerms[role]?.includes(needed)) || tokenPerms.includes(needed);
}

function requiredPermFor(pathname: string, method: string): Perm | null {
  const upper = method.toUpperCase();
  if (!['POST', 'PATCH', 'DELETE'].includes(upper)) {
    return null;
  }

  if (PUBLIC_WRITE_PATHS.has(pathname)) {
    return null;
  }

  if (pathname.startsWith('/api/catalog/product-types')) return 'catalog:publish';
  if (pathname.startsWith('/api/catalog/products')) return 'products:write';
  if (pathname.startsWith('/api/catalog/categories')) return 'catalog:publish';

  if (pathname.startsWith('/api/blog/categories')) return 'catalog:publish';
  if (pathname.startsWith('/api/blog/posts')) return 'catalog:publish';
  if (pathname.startsWith('/api/pages')) return 'catalog:publish';

  if (pathname.startsWith('/api/seo/meta-overrides')) return 'catalog:publish';
  if (pathname.startsWith('/api/settings/site-info')) return 'users:write';
  if (pathname.startsWith('/api/settings/site-config')) return 'users:write';

  if (pathname.startsWith('/api/media/upload')) return 'media:write';

  if (pathname.startsWith('/api/offers') && !pathname.startsWith('/api/offers/apply')) {
    return 'promotions:write';
  }
  if (pathname.startsWith('/api/transport') && !pathname.startsWith('/api/transport/quote')) {
    return 'orders:write';
  }

  if (pathname.startsWith('/api/invoices')) return 'orders:write';

  return null;
}

function isPublic(pathname: string, method: string): boolean {
  const upper = method.toUpperCase();

  if (pathname.startsWith('/api/auth/')) {
    return true;
  }

  if (pathname.startsWith('/api/media/') && upper === 'GET') {
    return true;
  }

  if (pathname.startsWith('/api/offers/apply') && (upper === 'GET' || upper === 'POST')) {
    return true;
  }

  if (pathname.startsWith('/api/transport/quote') && (upper === 'GET' || upper === 'POST')) {
    return true;
  }

  if (upper === 'GET') {
    if (pathname.startsWith('/api/blog/')) return true;
    if (pathname.startsWith('/api/pages')) return true;
    if (pathname.startsWith('/api/catalog/products')) return true;
    if (pathname.startsWith('/api/catalog/categories')) return true;
    if (pathname.startsWith('/api/seo/meta-overrides')) return true;
  }

  if (pathname === '/api/me') {
    return false;
  }

  return false;
}

async function verifyToken(token: string): Promise<AuthPayload | null> {
  try {
    const { payload } = await jwtVerify<AuthPayload>(token, secretKey, {
      algorithms: ['HS256'],
    });
    return payload;
  } catch (error) {
    console.warn('JWT verification failed in middleware', error);
    return null;
  }
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;
  const method = req.method;

  if (!pathname.startsWith('/api')) {
    return NextResponse.next();
  }
  if (pathname.startsWith('/api/torob')) {
    return NextResponse.next();
  }
  if (pathname.startsWith('/api/store/products') && req.method.toLowerCase() === 'get') {
    return NextResponse.next();
  }

  if (isPublic(pathname, method)) {
    return NextResponse.next();
  }

  const token = req.cookies.get('auth_token')?.value;
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const payload = await verifyToken(token);
  if (!payload || !payload.sub) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawRoles = payload.roles as unknown;
  const roles: Role[] = Array.isArray(rawRoles) && (rawRoles as Role[]).length > 0
    ? (rawRoles as Role[])
    : typeof rawRoles === 'string' && rawRoles.length > 0
      ? (rawRoles.split(',') as Role[])
      : ['customer'];

  const rawPerms = payload.permissions as unknown;
  const tokenPerms: Perm[] = Array.isArray(rawPerms)
    ? (rawPerms as Perm[])
    : typeof rawPerms === 'string' && rawPerms.length > 0
      ? (rawPerms.split(',') as Perm[])
      : [];

  const needed = requiredPermFor(pathname, method);
  if (
    needed
    &&
    !hasPerm(roles, needed, tokenPerms)
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const headers = new Headers(req.headers);
  headers.set('x-user-id', payload.sub);
  if (payload.phone) {
    headers.set('x-user-phone', String(payload.phone));
  }
  headers.set('x-user-roles', roles.join(','));

  return NextResponse.next({
    request: {
      headers,
    },
  });
}

export const config = {
  matcher: ['/api/:path*'],
};
