import { requireSession } from "@/lib/auth";
import { listConnections, listPendingClients, purgeStaleClients } from "@/lib/oauth";
import AppsView from "../../_components/apps-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connected apps" };

export default async function ConnectedAppsPage() {
  await requireSession();
  await purgeStaleClients();
  const [connections, pending] = await Promise.all([listConnections(), listPendingClients()]);
  return <AppsView connections={connections} pending={pending} />;
}
