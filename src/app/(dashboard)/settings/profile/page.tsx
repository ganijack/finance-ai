"use client";

import { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUser } from "@/hooks/use-user";
import { toast } from "sonner";
import { Loader2, ArrowLeft, Camera } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function EditProfilePage() {
  const { user, loading } = useUser();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user?.user_metadata) {
      setName(user.user_metadata.full_name || "");
      setUsername(user.user_metadata.username || "");
      if (user.user_metadata.avatar_url) {
        setAvatarPreview(user.user_metadata.avatar_url);
      }
    }
  }, [user]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image must be smaller than 2MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: name.trim(),
          username: username.trim(),
          ...(avatarPreview ? { avatar_url: avatarPreview } : {}),
        },
      });
      if (error) throw error;

      // Sync updated identity fields to PostgreSQL User record as well
      try {
        await fetch("/api/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: name.trim(),
            username: username.trim().replace(/^@+/, ""),
          }),
        });
      } catch {
        // Non-critical if DB sync fails; Supabase metadata is already updated
      }

      toast.success("Profile updated successfully!");
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update profile"
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="flex-1 w-full max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="mb-4">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="-ml-3 h-10 px-3 text-sm sm:text-base text-muted-foreground"
          >
            <Link href="/settings">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Settings
            </Link>
          </Button>
        </div>

        <Card className="border-border/60 rounded-2xl shadow-xs animate-fade-in">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-lg sm:text-xl">
              Personal Information
            </CardTitle>
            <CardDescription className="text-sm sm:text-base">
              Update your photo and personal details here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-base text-muted-foreground">
                  Loading...
                </span>
              </div>
            ) : (
              <form onSubmit={handleSave} className="space-y-6">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />

                {/* Avatar upload */}
                <div className="flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="relative group cursor-pointer rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                    aria-label="Change profile photo"
                  >
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/15 text-primary font-bold text-2xl uppercase overflow-hidden border-2 border-primary/30">
                      {avatarPreview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarPreview}
                          alt="Profile avatar"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        user?.email?.[0] || "?"
                      )}
                    </div>
                    <div className="absolute inset-0 bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Camera className="h-6 w-6 text-white" />
                    </div>
                  </button>
                  <div>
                    <h3 className="text-base font-medium">Profile Photo</h3>
                    <p className="text-sm text-muted-foreground mb-2">
                      JPG, GIF or PNG. Max size of 2MB.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-10 px-4 text-sm sm:text-base"
                    >
                      Upload new
                    </Button>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-sm sm:text-base">
                      Full Name
                    </Label>
                    <Input
                      id="name"
                      placeholder="John Doe"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-11 text-base px-3.5"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="username" className="text-sm sm:text-base">
                      Username
                    </Label>
                    <Input
                      id="username"
                      placeholder="johndoe"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="h-11 text-base px-3.5"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm sm:text-base">
                    Email Address
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    disabled
                    value={user?.email || ""}
                    className="h-11 text-base px-3.5 bg-muted/50"
                  />
                  <p className="text-sm text-muted-foreground">
                    Email address cannot be changed. Contact support if you need
                    to migrate your account.
                  </p>
                </div>

                <div className="flex justify-end pt-4 border-t border-border/60">
                  <Button
                    type="submit"
                    disabled={isSaving}
                    className="h-11 px-6 text-base"
                  >
                    {isSaving && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Save Changes
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
