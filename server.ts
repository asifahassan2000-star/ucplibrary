import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { db, getRoleHomePath, verifySessionToken } from './server/db.ts';
import {
  askLibraryAssistant,
  extractSmartSearchFilters,
  generatePersonalizedRecommendations,
} from './server/gemini.ts';
import type { InstitutionCode, Role } from './src/types/library.ts';

interface AuthedRequest extends Request {
  authUser?: { uid: number; role: Role };
  authToken?: string;
}

const SESSION_COOKIE_NAME = 'ulms_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const encoded = encodeURIComponent(token);
  const attrs = isHttpsRequest(req)
    ? `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=43200; HttpOnly; SameSite=None; Secure; Partitioned`
    : `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=43200; HttpOnly; SameSite=Lax`;
  res.setHeader('Set-Cookie', attrs);
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = isHttpsRequest(req)
    ? `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=None; Secure; Partitioned`
    : `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
  res.setHeader('Set-Cookie', attrs);
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice('Bearer '.length).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function verifyCookieMutationOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'ULMS-Client') return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication token required.' });
    return;
  }
  if (viaCookie && !verifyCookieMutationOrigin(req)) {
    res.status(403).json({ error: 'Cross-site request validation failed.' });
    return;
  }
  const decoded = verifySessionToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const user = db.getUserById(decoded.uid);
  if (!user || user.status === 'Archived') {
    res.status(401).json({ error: 'Account unavailable.' });
    return;
  }
  if ((user.role === 'Admin' || user.role === 'Librarian') && user.status !== 'Active') {
    res.status(403).json({ error: 'Staff account is inactive or pending Administrator approval.' });
    return;
  }
  req.authUser = { uid: user.id, role: user.role };
  req.authToken = token;
  next();
}

function requireRoles(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient role privileges for this operation.' });
      return;
    }
    next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ucp-pgc-library-portal' });
  });

  // 1. Auth Routes
  app.post('/api/auth/login', (req, res) => {
    // Strictly ignore any client-supplied role; trust only database user role.
    const { username, password } = req.body as { username?: unknown; password?: unknown };
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      res.status(400).json({ error: 'Username, email, or registration number and password are required.' });
      return;
    }
    try {
      const result = db.authenticate(username, password);
      if (!result) {
        res.status(401).json({ error: 'Invalid credentials. Please verify your details and try again.' });
        return;
      }
      setSessionCookie(req, res, result.token);
      res.json(result);
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const { token, viaCookie } = extractToken(req);
    if (viaCookie && !verifyCookieMutationOrigin(req)) {
      res.status(403).json({ error: 'Cross-site request validation failed.' });
      return;
    }
    if (token) {
      db.revokeSessionToken(token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/academic-config', (_req, res) => {
    res.json({ academicConfig: db.getAcademicConfig() });
  });

  app.post('/api/auth/signup', (req, res) => {
    try {
      const result = db.signupMember(req.body);
      if (!result.pendingApproval && result.token) {
        setSessionCookie(req, res, result.token);
      }
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = db.getUserById(req.authUser!.uid);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      user,
      settings: db.getSettings(),
      policies: db.getPolicies(),
      academicConfig: db.getAcademicConfig(),
      redirectPath: getRoleHomePath(user.role),
    });
  });

  // 1b. Admin-Only Overview & Institutions Routes
  app.get('/api/admin/overview', requireAuth, requireRoles('Admin'), (_req, res) => {
    res.json(db.getAdminOverview());
  });

  app.get('/api/institutions', requireAuth, (_req, res) => {
    res.json(db.getInstitutionDirectory());
  });

  app.post('/api/institutions/departments', requireAuth, requireRoles('Admin'), (req: AuthedRequest, res) => {
    try {
      const { name, institutionCode } = req.body as { name: string; institutionCode: InstitutionCode };
      const department = db.addDepartment(req.authUser!.uid, { name, institutionCode });
      res.status(201).json({ department });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 2. Dashboard
  app.get('/api/dashboard', requireAuth, (_req, res) => {
    res.json(db.getDashboardData());
  });

  // 3. Books & Physical Copies
  app.get('/api/books', requireAuth, (req, res) => {
    const includeArchived = req.query.includeArchived === 'true';
    res.json({ books: db.getBooksWithAvailability(includeArchived) });
  });

  app.post('/api/books', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const book = db.createBook(req.authUser!.uid, req.body);
      res.status(201).json({ book });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/books/:id', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const book = db.updateBook(req.authUser!.uid, Number(req.params.id), req.body);
      res.json({ book });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/books/:id/copies', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const copy = db.addBookCopy(req.authUser!.uid, Number(req.params.id), req.body);
      res.status(201).json({ copy });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/copies/:id/status', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const { status } = req.body as { status: 'Available' | 'Maintenance' | 'Lost' };
      const copy = db.updateCopyStatus(req.authUser!.uid, Number(req.params.id), status);
      res.json({ copy });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 4. Members
  app.get('/api/members', requireAuth, (req: AuthedRequest, res) => {
    const members = db.getMembers();
    if (req.authUser!.role === 'Admin' || req.authUser!.role === 'Librarian') {
      res.json({ members });
    } else {
      res.json({ members: members.filter((m) => m.id === req.authUser!.uid) });
    }
  });

  app.post('/api/members', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const member = db.createMember(req.authUser!.uid, req.body);
      res.status(201).json({ member });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/members/:id/status', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const { status } = req.body as { status: 'Active' | 'Suspended' | 'Archived' };
      const member = db.updateMemberStatus(req.authUser!.uid, Number(req.params.id), status);
      res.json({ member });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/members/:id/academic', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const member = db.updateMemberAcademicProfile(req.authUser!.uid, Number(req.params.id), req.body);
      res.json({ member });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 5. Circulation (Issue, Return, Renew)
  app.get('/api/loans', requireAuth, (req: AuthedRequest, res) => {
    const allLoans = db.getEnrichedLoans();
    if (req.authUser!.role === 'Admin' || req.authUser!.role === 'Librarian') {
      res.json({ loans: allLoans });
    } else {
      res.json({ loans: allLoans.filter((l) => l.memberId === req.authUser!.uid) });
    }
  });

  app.post('/api/loans/issue', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const { memberId, copyId, customDueDate } = req.body as {
        memberId: number;
        copyId: number;
        customDueDate?: string;
      };
      const loan = db.issueCopy(req.authUser!.uid, Number(memberId), Number(copyId), customDueDate);
      res.status(201).json({ loan });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/loans/:id/return', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const result = db.returnLoan(req.authUser!.uid, Number(req.params.id));
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/loans/:id/renew', requireAuth, (req: AuthedRequest, res) => {
    try {
      const loan = db.renewLoan(req.authUser!.uid, Number(req.params.id));
      res.json({ loan });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 6. Reservations
  app.get('/api/reservations', requireAuth, (req: AuthedRequest, res) => {
    const all = db.getEnrichedReservations();
    if (req.authUser!.role === 'Admin' || req.authUser!.role === 'Librarian') {
      res.json({ reservations: all });
    } else {
      res.json({ reservations: all.filter((r) => r.memberId === req.authUser!.uid) });
    }
  });

  app.post('/api/reservations', requireAuth, (req: AuthedRequest, res) => {
    try {
      const { bookId, memberId } = req.body as { bookId: number; memberId?: number };
      const reservation = db.createReservation(req.authUser!.uid, Number(bookId), memberId ? Number(memberId) : undefined);
      res.status(201).json({ reservation });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/reservations/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    try {
      const reservation = db.cancelReservation(req.authUser!.uid, Number(req.params.id));
      res.json({ reservation });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 7. Fines & Payments
  app.get('/api/fines', requireAuth, (req: AuthedRequest, res) => {
    const all = db.getEnrichedFines();
    if (req.authUser!.role === 'Admin' || req.authUser!.role === 'Librarian') {
      res.json({ fines: all });
    } else {
      res.json({ fines: all.filter((f) => f.memberId === req.authUser!.uid) });
    }
  });

  app.post('/api/fines/:id/pay', requireAuth, requireRoles('Admin', 'Librarian'), (req: AuthedRequest, res) => {
    try {
      const { amountPaisa, method } = req.body as {
        amountPaisa: number;
        method: 'Cash' | 'Card' | 'CampusWallet' | 'Waiver';
      };
      const result = db.recordFinePayment(req.authUser!.uid, Number(req.params.id), Number(amountPaisa), method);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 8. Reports
  app.get('/api/reports', requireAuth, requireRoles('Admin', 'Librarian'), (req, res) => {
    const fromDate = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toDate = typeof req.query.to === 'string' ? req.query.to : undefined;
    res.json(db.getReportsData(fromDate, toDate));
  });

  // 9. Settings & Policies
  app.get('/api/settings', requireAuth, (_req, res) => {
    res.json({
      policies: db.getPolicies(),
      settings: db.getSettings(),
      academicConfig: db.getAcademicConfig(),
    });
  });

  app.put('/api/settings/policies', requireAuth, requireRoles('Admin'), (req: AuthedRequest, res) => {
    try {
      const policies = db.updatePolicies(req.authUser!.uid, req.body.policies);
      res.json({ policies });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.put('/api/settings/general', requireAuth, requireRoles('Admin'), (req: AuthedRequest, res) => {
    try {
      const settings = db.updateSettings(req.authUser!.uid, req.body);
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.put('/api/settings/academic-config', requireAuth, requireRoles('Admin'), (req: AuthedRequest, res) => {
    try {
      const academicConfig = db.updateAcademicConfig(req.authUser!.uid, req.body);
      res.json({ academicConfig });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // 10. Server-Side Gemini AI Routes (Collection & Institution Aware)
  app.post('/api/ai/assistant', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { message, history } = req.body as {
        message?: string;
        history?: { role: 'user' | 'assistant'; text: string }[];
      };
      if (!message || !message.trim()) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }
      const user = db.getUserById(req.authUser!.uid)!;
      const permittedCatalog = db.getPermittedCatalogForUser(user.id);
      const result = await askLibraryAssistant({
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
        catalog: permittedCatalog,
        policies: db.getPolicies(),
        userProfile: {
          role: user.role,
          memberCategory: user.memberCategory,
          institution: user.institution,
          department: user.department,
          programme: user.programme,
          semester: user.semester,
          collegeClass: user.collegeClass,
          subjectGroup: user.subjectGroup,
        },
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: (err as Error).message || 'AI Assistant unavailable.' });
    }
  });

  app.post('/api/ai/smart-search', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { query } = req.body as { query?: string };
      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Search query cannot be empty.' });
        return;
      }
      const catalog = db.getPermittedCatalogForUser(req.authUser!.uid);
      const categories = Array.from(new Set(catalog.map((b) => b.category)));
      const programmeNames = db.getAcademicConfig().ucpProgrammes.map((p) => p.name);
      const filters = await extractSmartSearchFilters({
        query: query.trim(),
        categories,
        programmeNames,
      });

      const structuredMatches = catalog.filter((b) => {
        if (filters.institution && !b.institutionCodes.includes(filters.institution)) return false;
        if (filters.collegeClass && b.collegeClass !== filters.collegeClass) return false;
        if (filters.degreeType && b.degreeType !== filters.degreeType) return false;
        if (filters.programme && !b.programmeNames.includes(filters.programme)) return false;
        if (filters.collectionType === 'Faculty Reference' && !b.isFacultyReference) return false;
        if (filters.collectionType === 'Research & Reference' && !b.isResearchReference) return false;
        if (filters.collectionType === 'General Academic' && !b.isGeneral) return false;
        if (filters.category && b.category !== filters.category) return false;
        if (filters.minYear && b.publicationYear < filters.minYear) return false;
        if (filters.availableOnly && b.availableCopies === 0) return false;
        return true;
      });

      const stopWords = new Set(['book', 'books', 'find', 'search', 'for', 'textbook', 'textbooks', 'reference']);
      const kwList = filters.keywords
        .map((k) => k.toLowerCase().trim())
        .filter((k) => k && !stopWords.has(k));

      const scored = structuredMatches
        .map((b) => {
          const hay = [
            b.title,
            b.authors,
            b.subject || '',
            b.category,
            b.isbn13,
            b.summary,
            b.collegeClass || '',
            b.degreeType || '',
            b.institutionCodes.join(' '),
            b.programmeNames.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          const score = kwList.reduce((acc, kw) => acc + (hay.includes(kw) ? 1 : 0), 0);
          return { book: b, score };
        })
        .sort((a, b) => b.score - a.score);

      const hasStructuredFilter = Boolean(
        filters.institution ||
          filters.collegeClass ||
          filters.degreeType ||
          filters.programme ||
          filters.collectionType ||
          filters.category
      );

      const matchedByKeyword = scored.filter((item) => item.score > 0).map((item) => item.book);
      const finalResults =
        kwList.length === 0
          ? scored.map((i) => i.book)
          : matchedByKeyword.length > 0
            ? matchedByKeyword
            : hasStructuredFilter
              ? scored.map((i) => i.book)
              : [];

      res.json({ filters, results: finalResults });
    } catch (err) {
      res.status(502).json({ error: (err as Error).message || 'Smart Search unavailable.' });
    }
  });

  app.post('/api/ai/recommendations', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = db.getUserById(req.authUser!.uid)!;
      const borrowedTitles = db.getPatronLoanHistoryTitles(user.id);
      const catalog = db.getPermittedCatalogForUser(user.id);
      const recommendations = await generatePersonalizedRecommendations({
        user,
        borrowedTitles,
        catalog,
      });
      res.json({ recommendations, borrowedCount: borrowedTitles.length });
    } catch (err) {
      res.status(502).json({ error: (err as Error).message || 'Recommendations unavailable.' });
    }
  });

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`UCP–PGC Library Services Portal running on http://0.0.0.0:${port}`);
  });
}

startServer();
