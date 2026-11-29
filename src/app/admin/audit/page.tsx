import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDistanceToNow } from "date-fns";

export const dynamic = "force-dynamic";

export default async function AuditLogs() {
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Audit Logs
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1">
          Track system events and administrative actions.
        </p>
      </div>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base">Recent Administrative Actions</CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <div className="px-6 py-12 text-center text-muted-foreground">
              <p className="text-sm">No audit logs found.</p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-border/60">
                {logs.map((log) => (
                  <div key={log.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-blue-600 dark:text-blue-400">
                        {log.action}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(log.createdAt), {
                          addSuffix: true,
                        })}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground break-all">
                      {log.userId}
                    </p>
                    <p className="text-xs text-foreground/80">
                      {log.details || "-"}
                    </p>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block rounded-lg border border-border/60 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase bg-muted/40 border-b border-border/60 text-muted-foreground">
                    <tr>
                      <th className="px-6 py-3.5 font-medium">Action</th>
                      <th className="px-6 py-3.5 font-medium">User ID</th>
                      <th className="px-6 py-3.5 font-medium">Details</th>
                      <th className="px-6 py-3.5 font-medium text-right">
                        Time
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {logs.map((log) => (
                      <tr
                        key={log.id}
                        className="hover:bg-accent/40 transition-colors"
                      >
                        <td className="px-6 py-4 font-semibold text-blue-600 dark:text-blue-400">
                          {log.action}
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-muted-foreground">
                          {log.userId}
                        </td>
                        <td className="px-6 py-4 text-muted-foreground">
                          {log.details || "-"}
                        </td>
                        <td className="px-6 py-4 text-right text-muted-foreground whitespace-nowrap">
                          {formatDistanceToNow(new Date(log.createdAt), {
                            addSuffix: true,
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
