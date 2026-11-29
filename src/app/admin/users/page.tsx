import { prisma } from "@/lib/prisma";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { UserX } from "lucide-react";
import { UserActions } from "@/components/admin/user-actions";

export const dynamic = "force-dynamic";

export default async function UsersManagement() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          User Management
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base mt-1">
          Manage accounts, roles, and access permissions.
        </p>
      </div>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base">Directory</CardTitle>
          <CardDescription>
            Showing users currently recorded in the local database.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {users.length === 0 ? (
            <div className="px-6 py-12 text-center text-muted-foreground">
              <UserX className="h-8 w-8 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No users found.</p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-border/60">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium break-all">{u.email}</p>
                      <p className="font-mono text-xs text-muted-foreground break-all">
                        {u.id}
                      </p>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          u.role === "ADMIN"
                            ? "bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30"
                            : "bg-muted text-muted-foreground border border-border/60"
                        }`}
                      >
                        {u.role}
                      </span>
                    </div>
                    <UserActions userId={u.id} email={u.email} role={u.role} />
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block rounded-lg border border-border/60 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase bg-muted/40 border-b border-border/60 text-muted-foreground">
                    <tr>
                      <th className="px-6 py-3.5 font-medium">Email</th>
                      <th className="px-6 py-3.5 font-medium">User ID</th>
                      <th className="px-6 py-3.5 font-medium">Role</th>
                      <th className="px-6 py-3.5 font-medium text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {users.map((u) => (
                      <tr
                        key={u.id}
                        className="hover:bg-accent/40 transition-colors"
                      >
                        <td className="px-6 py-4 font-medium">{u.email}</td>
                        <td className="px-6 py-4 font-mono text-xs text-muted-foreground">
                          {u.id}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                              u.role === "ADMIN"
                                ? "bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30"
                                : "bg-muted text-muted-foreground border border-border/60"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <UserActions
                            userId={u.id}
                            email={u.email}
                            role={u.role}
                          />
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
