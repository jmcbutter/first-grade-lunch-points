import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("one shared password gate wraps every page and protects leaderboard data", async () => {
  const [
    layout,
    gate,
    auth,
    loginRoute,
    leaderboardRoute,
    teacher,
    board,
    styles,
  ] = await Promise.all([
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ApplicationGate.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/auth.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/leaderboard/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(layout, /APP_SESSION_COOKIE_NAME/);
  assert.match(layout, /hasSessionCookie \? null : false/);
  assert.match(layout, /<ApplicationGate initialAuthenticated=\{hasSessionCookie \? null : false\}>[\s\S]*\{children\}/);

  assert.match(gate, /Lunch Stars is ready!/);
  assert.match(gate, /School password/);
  assert.match(gate, /beary-baby-closed\.png/);
  assert.match(gate, /body: JSON\.stringify\(\{ password \}\)/);
  assert.match(gate, /fetch\("\/api\/auth\/session", \{ cache: "no-store" \}\)/);
  assert.match(gate, /window\.setInterval\(checkSession, 60_000\)/);
  assert.match(gate, /APP_AUTH_CHANGED_EVENT/);
  assert.match(gate, /authenticated === null/);
  assert.match(gate, /Waking up Beary…/);
  assert.match(gate, /aria-label=\{showPassword \? "Hide password" : "Show password"\}/);

  const appPasswordAt = auth.indexOf('runtimeValue("APP_PASSWORD")');
  const legacyPinAt = auth.indexOf('runtimeValue("TEACHER_PIN")');
  assert.ok(appPasswordAt >= 0 && legacyPinAt > appPasswordAt);
  assert.match(auth, /LOCAL_DEMO_PASSWORD = "ldls2026"/);
  assert.match(auth, /password\.length < 4/);
  assert.match(auth, /password\.length > 128/);
  assert.match(auth, /HttpOnly; SameSite=Strict/);
  assert.match(auth, /export async function requireAppAccess\(request: Request\)/);

  assert.match(loginRoute, /const password = body\.password \?\? body\.pin/);
  assert.match(loginRoute, /await passwordMatches\(request, password\)/);
  assert.match(loginRoute, /await checkLoginThrottle\(request\)/);
  assert.match(leaderboardRoute, /export async function GET\(request: Request\)/);
  assert.match(leaderboardRoute, /await requireAppAccess\(request\)/);

  assert.doesNotMatch(teacher, /function LoginCard|Teacher PIN|fetch\("\/api\/auth\/login"/);
  assert.match(teacher, /lockLunchStars\(\)/);
  assert.match(board, /response\.status === 401[\s\S]*announceAppAuthChange\(\)/);
  assert.match(board, /className="quiet-button board-lock-button"/);

  assert.match(styles, /\.app-gate\s*\{[^}]*min-height:\s*100dvh[^}]*place-items:\s*center/);
  assert.match(styles, /\.login-card__beary\s*\{[^}]*border-radius:\s*50%/);
  assert.match(styles, /\.login-card__password > button\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/);
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*\.board-lock-button\s*\{[^}]*display:\s*inline-flex/);
});
