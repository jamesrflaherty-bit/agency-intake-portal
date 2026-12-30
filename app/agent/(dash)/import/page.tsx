import { notFound } from "next/navigation";
import { getConfig } from "@/config";
import { requireAgent } from "@/lib/auth";
import { ImportForm } from "./ImportForm";

export const metadata = { title: "Bring in your client list" };

export default async function ImportPage() {
  await requireAgent();
  if (!getConfig().features.crm) notFound();
  return (
    <div>
      <h1 className="title-1">Bring in your client list</h1>
      <p className="mt-5 max-w-prose text-lg text-soft">
        Save your spreadsheet as a CSV file and choose it here. You see what will be saved before anything is. Clients added this way get no welcome messages. Anyone with a review date and an email gets your yearly review email.
      </p>
      <ImportForm />
    </div>
  );
}
