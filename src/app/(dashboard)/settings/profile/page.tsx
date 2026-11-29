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
import {
  Loader2,
  ArrowLeft,
  Camera,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function EditProfilePage() {
  const { user, loading } = useUser();

  // Personal Information form state
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Separate Change Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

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
      const cleanedUsername = username.trim().replace(/^@+/, "");
      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: name.trim(),
          username: cleanedUsername,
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
            username: cleanedUsername,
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentPassword) {
      toast.error("Please enter your current password.");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmNewPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    if (newPassword === currentPassword) {
      toast.error("New password must be different from your current password.");
      return;
    }

    if (!user?.email) {
      toast.error("Unable to verify your account email.");
      return;
    }

    setIsSavingPassword(true);
    try {
      const supabase = createClient();

      // Verify current password first
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });

      if (verifyError) {
        toast.error("Current password is incorrect.");
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) throw updateError;

      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success("Password updated successfully!");
    } catch (error: unknown) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update password"
      );
    } finally {
      setIsSavingPassword(false);
    }
  };

  const passwordsMismatch =
    confirmNewPassword.length > 0 && newPassword !== confirmNewPassword;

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

        {/* Personal Information Card (Independent Save) */}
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

        {/* Change Password Card (Independent Save) */}
        <Card className="border-border/60 rounded-2xl shadow-xs animate-fade-in">
          <CardHeader className="space-y-1.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/10 shrink-0">
                <Lock className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <CardTitle className="text-lg sm:text-xl">
                  Change Password
                </CardTitle>
                <CardDescription className="text-sm sm:text-base">
                  Update your account password independently from your profile details.
                </CardDescription>
              </div>
            </div>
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
              <form onSubmit={handleChangePassword} className="space-y-5">
                <div className="space-y-2">
                  <Label
                    htmlFor="currentPassword"
                    className="text-sm sm:text-base"
                  >
                    Current Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="currentPassword"
                      type={showCurrentPassword ? "text" : "password"}
                      placeholder="Enter current password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      disabled={isSavingPassword}
                      className="h-11 text-base px-3.5 pr-11"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowCurrentPassword((prev) => !prev)}
                      aria-label={
                        showCurrentPassword
                          ? "Hide current password"
                          : "Show current password"
                      }
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label
                      htmlFor="newPassword"
                      className="text-sm sm:text-base"
                    >
                      New Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="newPassword"
                        type={showNewPassword ? "text" : "password"}
                        placeholder="At least 6 characters"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        disabled={isSavingPassword}
                        className="h-11 text-base px-3.5 pr-11"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={
                          showNewPassword
                            ? "Hide new password"
                            : "Show new password"
                        }
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    {newPassword.length > 0 && newPassword.length < 6 && (
                      <p className="text-sm text-destructive">
                        Password must be at least 6 characters.
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label
                      htmlFor="confirmNewPassword"
                      className="text-sm sm:text-base"
                    >
                      Confirm New Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="confirmNewPassword"
                        type={showConfirmNewPassword ? "text" : "password"}
                        placeholder="Re-enter new password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        disabled={isSavingPassword}
                        className="h-11 text-base px-3.5 pr-11"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 text-muted-foreground hover:text-foreground"
                        onClick={() =>
                          setShowConfirmNewPassword((prev) => !prev)
                        }
                        aria-label={
                          showConfirmNewPassword
                            ? "Hide confirm new password"
                            : "Show confirm new password"
                        }
                      >
                        {showConfirmNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    {passwordsMismatch && (
                      <p className="text-sm text-destructive">
                        Passwords do not match.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-border/60">
                  <Button
                    type="submit"
                    disabled={isSavingPassword}
                    className="h-11 px-6 text-base bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {isSavingPassword && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Update Password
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
