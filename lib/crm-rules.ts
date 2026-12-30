/** Agency CRM rules with no database access, so browser forms can use them too. */
import { addDays, daysBetween } from "@/lib/septic-dates";
import { looksSensitive } from "@/lib/ssn-guard";

export const POLICY_KINDS = ["annuity", "term", "permanent", "final_expense", "other"] as const;
export type PolicyKind = (typeof POLICY_KINDS)[number];
export const POLICY_LABELS: Record<PolicyKind, string> = {
  annuity: "Fixed annuity",
  term: "Term life",
  permanent: "Whole / permanent life",
  final_expense: "Final expense",
  other: "Other",
};

/** How long before the date it's worth calling: an annuity needs a decision, a term policy needs underwriting. */
export const CALL_DAYS: Partial<Record<PolicyKind, number>> = { annuity: 120, term: 365 };

export type KeyDated = { kind: PolicyKind; keyDate: string | null; handled: boolean };

/** Is this policy's date close enough to call about? Past dates stay until they're marked as handled. */
export function worthACall(p: KeyDated, todayIso: string): boolean {
  const days = CALL_DAYS[p.kind];
  return !!p.keyDate && !p.handled && days !== undefined && p.keyDate <= addDays(todayIso, days);
}

/** "Guarantee ends in 42 days", "Term ended 3 days ago". */
export function keyDateText(p: { kind: PolicyKind; keyDate: string }, todayIso: string): string {
  const d = daysBetween(todayIso, p.keyDate);
  const n = Math.abs(d);
  const span = n < 60 ? `${n} ${n === 1 ? "day" : "days"}` : `${Math.round(n / 30.4)} months`;
  const what = p.kind === "annuity" ? "Guarantee" : p.kind === "term" ? "Term" : "Date";
  return d === 0 ? `${what} ends today` : d > 0 ? `${what} ends in ${span}` : `${what} ended ${span} ago`;
}

export const PARTNER_STAGES = ["to_contact", "contacted", "met", "referring", "not_now"] as const;
export type PartnerStage = (typeof PARTNER_STAGES)[number];
export const PARTNER_LABELS: Record<PartnerStage, string> = {
  to_contact: "Not contacted yet",
  contacted: "Contacted",
  met: "Met",
  referring: "Sends referrals",
  not_now: "Not now",
};
export const TOUCHES = ["call", "visit", "email", "letter"] as const;
export type Touch = (typeof TOUCHES)[number];
export const TOUCH_LABELS: Record<Touch, string> = { call: "Called", visit: "Stopped in", email: "Emailed", letter: "Sent a letter" };

// ---------- spreadsheet import ----------

/** Rows from CSV or tab-separated text, as Excel and Google Sheets save it. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const first = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = (first.match(/\t/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}

/** "3/9/2027", "03-09-27" or "2027-03-09" to 2027-03-09. Empty when it isn't a real date. */
export function readDate(v: string): string {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v), us = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})$/.exec(v);
  const p = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3].length === 2 ? `20${us[3]}` : us[3], us[1], us[2]] : null;
  if (!p) return "";
  const s = `${p[0]}-${p[1].padStart(2, "0")}-${p[2].padStart(2, "0")}`, d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? "" : s;
}

export function readKind(v: string): PolicyKind | null {
  const s = v.toLowerCase();
  if (!s) return null;
  if (/annuit|myga|spia/.test(s)) return "annuity";
  if (/term|return of premium|\brop\b/.test(s)) return "term";
  if (/final|burial/.test(s)) return "final_expense";
  if (/whole|universal|permanent|\bul\b|\biul\b|\bwl\b/.test(s)) return "permanent";
  return "other";
}

const COLUMNS = {
  firstName: /^(first|first name|given name)$/,
  lastName: /^(last|last name|surname|family name)$/,
  name: /^(name|full name|client|client name|contact|insured|owner)$/,
  email: /^(e-?mail|e-?mail address)$/,
  phone: /^(phone|phone number|cell|mobile|home phone|telephone)$/,
  address: /^(address|street|street address|mailing address|home address)$/,
  kind: /^(product|type|policy type|plan|product type|kind)$/,
  carrier: /^(carrier|company|insurer|insurance company)$/,
  amount: /^(amount|face amount|death benefit|deposit|premium deposit|account value|value|coverage)$/,
  issueDate: /^(issue date|issued|effective date|start date|policy date)$/,
  keyDate: /^(guarantee ends|guarantee end|guarantee end date|maturity|maturity date|term end|term ends|term end date|end date|expiration|expiration date|surrender end)$/,
  reviewDate: /^(review|review date|annual review)$/,
} as const;
type Column = keyof typeof COLUMNS;

export type ImportRow = {
  line: number;
  firstName: string; lastName: string; email: string; phone: string; address: string;
  kind: PolicyKind | null; carrier: string; amount: number | null; issueDate: string; keyDate: string; reviewDate: string;
};
export type ImportPlan = { rows: ImportRow[]; problems: { line: number; why: string }[]; ignored: string[] };

/** Turns a client list into rows to save, and says plainly what it can't use. Nothing is guessed. */
export function planImport(text: string): ImportPlan {
  const [head, ...body] = parseCsv(text);
  const plan: ImportPlan = { rows: [], problems: [], ignored: [] };
  if (!head) return plan;
  const at: Partial<Record<Column, number>> = {};
  head.forEach((h, i) => {
    const key = h.toLowerCase().replace(/[_*:]+/g, " ").replace(/\s+/g, " ").trim();
    const col = (Object.keys(COLUMNS) as Column[]).find((c) => COLUMNS[c].test(key));
    if (col && at[col] === undefined) at[col] = i;
    else if (key) plan.ignored.push(h);
  });
  if (at.firstName === undefined && at.name === undefined) {
    plan.problems.push({ line: 1, why: "The first row needs column names, including First name or Name." });
    return plan;
  }
  body.forEach((r, i) => {
    const line = i + 2, get = (c: Column) => (at[c] === undefined ? "" : (r[at[c]!] ?? ""));
    let firstName = get("firstName"), lastName = get("lastName");
    if (!firstName && get("name")) {
      const n = get("name"), comma = n.split(",");
      if (comma.length === 2) [lastName, firstName] = comma.map((x) => x.trim());
      else { const w = n.split(/\s+/); firstName = w[0]; lastName = w.slice(1).join(" "); }
    }
    const digits = get("phone").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    const email = get("email").toLowerCase();
    const bad = (why: string) => plan.problems.push({ line, why });
    if (!firstName) return bad("No name.");
    if (get("phone") && digits.length !== 10) return bad("The phone number doesn't have 10 digits.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad("The email address doesn't look right.");
    if (!digits && !email) return bad("No phone or email, so there's no way to reach them.");
    if ([firstName, lastName, get("address"), get("carrier")].some(looksSensitive)) return bad("Has what looks like a Social Security or card number.");
    for (const c of ["issueDate", "keyDate", "reviewDate"] as const) if (get(c) && !readDate(get(c))) return bad(`"${get(c)}" isn't a date. Use 3/9/2027.`);
    const amount = get("amount").replace(/[$,\s]/g, "");
    if (amount && !/^\d+(\.\d+)?$/.test(amount)) return bad(`"${get("amount")}" isn't a dollar amount.`);
    plan.rows.push({
      line, firstName: firstName.slice(0, 60), lastName: lastName.slice(0, 120), email, phone: digits, address: get("address").slice(0, 210),
      kind: readKind(get("kind")), carrier: get("carrier").slice(0, 120), amount: amount ? Number(amount) : null,
      issueDate: readDate(get("issueDate")), keyDate: readDate(get("keyDate")), reviewDate: readDate(get("reviewDate")),
    });
  });
  return plan;
}

const CHUNK = 100;
/** The rows as small lists to send one at a time. Only what will be saved is in them; other columns never leave the browser. */
export function importChunks(rows: ImportRow[]): string[] {
  const head = ["First name", "Last name", "Email", "Phone", "Address", "Product", "Company", "Amount", "Issue date", "Guarantee ends", "Review date"];
  const line = (r: ImportRow) => [r.firstName, r.lastName, r.email, r.phone, r.address, r.kind ? POLICY_LABELS[r.kind] : "", r.carrier, r.amount ?? "", r.issueDate, r.keyDate, r.reviewDate];
  const csv = (cells: unknown[]) => cells.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",");
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push([csv(head), ...rows.slice(i, i + CHUNK).map((r) => csv(line(r)))].join("\n"));
  return out;
}

export type PartnerRow = { name: string; kind: string; city: string; phone: string; website: string; why: string };
/** A list of businesses: name, type, city, phone, website, why. */
export function planPartners(text: string): PartnerRow[] {
  const [head, ...body] = parseCsv(text);
  if (!head) return [];
  const i = (...n: string[]) => head.findIndex((h) => n.includes(h.toLowerCase().trim()));
  const c = { name: i("name", "business", "business name"), kind: i("type", "kind", "category"), city: i("city", "town"), phone: i("phone", "phone number"), website: i("website", "site", "url"), why: i("why", "notes", "note") };
  if (c.name < 0) return [];
  const g = (r: string[], k: number, n: number) => (k < 0 ? "" : (r[k] ?? "").slice(0, n));
  return body
    .map((r) => {
      const digits = g(r, c.phone, 40).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""), site = g(r, c.website, 300);
      return { name: g(r, c.name, 160), kind: g(r, c.kind, 80), city: g(r, c.city, 80), phone: digits.length === 10 ? digits : "", website: /^https?:\/\//i.test(site) ? site : "", why: g(r, c.why, 400) };
    })
    .filter((p) => p.name);
}

// ---------- finding leads ----------

const LIFE: PolicyKind[] = ["term", "permanent", "final_expense"];
export const GAPS = ["life_no_annuity", "annuity_no_life", "nothing_on_file"] as const;
export type Gap = (typeof GAPS)[number];

/** What a client doesn't have with this agent yet. It only knows what has been entered. */
export function clientGap(kinds: PolicyKind[]): Gap | null {
  if (!kinds.length) return "nothing_on_file";
  const life = kinds.some((k) => LIFE.includes(k)), annuity = kinds.includes("annuity");
  return life && !annuity ? "life_no_annuity" : annuity && !life ? "annuity_no_life" : null;
}

/** Someone asked about it, or has a reminder set, so they leave the list for a while. */
export const ASKED_DAYS = 180;

/** Local businesses that meet people right when they need life insurance or an annuity. `search` is what to look up on a map. */
export const PARTNER_KINDS = [
  { id: "accountant", label: "Accountants", kind: "Accountant", search: "accountant CPA", why: "They see savings, CDs coming due and new retirees at tax time.", ask: "When a client asks where to put money they can't afford to lose, who do you send them to?" },
  { id: "attorney", label: "Estate and elder law attorneys", kind: "Estate attorney", search: "estate planning elder law attorney", why: "Wills, trusts and probate turn up missing life insurance and money that needs a home.", ask: "When a will shows there isn't enough coverage, who do your clients call?" },
  { id: "funeral", label: "Funeral homes", kind: "Funeral home", search: "funeral home", why: "Families ask about paying for a funeral ahead of time, and about the payout they just received.", ask: "Do families ever ask you how to set money aside for this?" },
  { id: "agency", label: "Home and auto insurance agencies", kind: "Home and auto insurance agency", search: "home auto insurance agency", why: "Many don't write life insurance or annuities, and their clients ask anyway.", ask: "Who handles life insurance and annuities when your clients ask?" },
  { id: "hr", label: "Payroll and HR companies", kind: "Payroll and HR", search: "payroll HR company", why: "They know who is about to retire.", ask: "What do people ask you when they're about to retire?" },
  { id: "home_loans", label: "Mortgage and real estate offices", kind: "Mortgage or real estate", search: "mortgage lender", why: "A new mortgage is the most common reason a family looks for term life.", ask: "Do your buyers ask how the house gets paid off if something happens?" },
] as const;
export const mapSearch = (what: string, town: string, state: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${what} near ${town}, ${state}`)}`;

/** The day itself if the office is open then, otherwise the next open day. */
export function openDay(iso: string, openDays: number[]): string {
  for (let i = 0; i < 7; i++) {
    const d = addDays(iso, i);
    if (openDays.includes(new Date(`${d}T12:00:00Z`).getUTCDay())) return d;
  }
  return iso;
}
