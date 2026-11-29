export const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n || 0);

export const formatPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p;
};

export const formatDateTime = (d: Date | string | null, timeZone = "America/New_York") =>
  d
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(d))
    : "";

export const formatDate = (d: Date | string | null, timeZone = "America/New_York") =>
  d ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone }).format(new Date(d)) : "";
