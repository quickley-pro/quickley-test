import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { AuthProvider } from "@/hooks/useAuth";
import { Toaster } from "sonner";
import { BottomNav } from "@/components/BottomNav";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { ThemeProvider } from "@/hooks/useTheme";
import { installNotificationSoundUnlock } from "@/lib/notification-sound";
import { useEffect } from "react";
import { NotificationSoundListener } from "@/components/NotificationSoundListener";
import { LanguageProvider } from "@/hooks/useLanguage";
import { OneSignalIdentitySync } from "@/components/OneSignalIdentitySync";

const themeInitScript = `(() => {
  try {
    const savedTheme = localStorage.getItem("engezny-theme");
    const isDark = savedTheme === "dark" || (
      savedTheme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches
    );
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  } catch (error) {
    console.warn("Unable to initialize the saved theme preference.", error);
  }
})();`;
const languageInitScript = `(() => {
  try {
    const language = localStorage.getItem("engezny-language") === "en" ? "en" : "ar";
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  } catch (error) {
    console.warn("Unable to initialize the saved language preference.", error);
  }
})();`;

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#f8fafc" },
      { name: "color-scheme", content: "light dark" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Quickley" },
      { title: "Quickley - خدمات صيانة بالسويس" },
      {
        name: "description",
        content:
          "Quickley تربط العملاء بأفضل الفنيين المعتمدين في السويس. اطلب خدمتك واحصل على عروض فورية.",
      },
      { name: "author", content: "Quickley" },
      { property: "og:title", content: "Quickley - خدمات صيانة بالسويس" },
      {
        property: "og:description",
        content:
          "Quickley تربط العملاء بأفضل الفنيين المعتمدين في السويس. اطلب خدمتك واحصل على عروض فورية.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Quickley - خدمات صيانة بالسويس" },
      {
        name: "twitter:description",
        content:
          "Quickley تربط العملاء بأفضل الفنيين المعتمدين في السويس. اطلب خدمتك واحصل على عروض فورية.",
      },
      {
        property: "og:image",
        content:
          "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/2a27a553-6164-47ab-9815-74721d6caec2",
      },
      {
        name: "twitter:image",
        content:
          "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/2a27a553-6164-47ab-9815-74721d6caec2",
      },
    ],
    links: [
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/engezny-logo.png" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&family=Tajawal:wght@400;500;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: languageInitScript }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  useEffect(() => installNotificationSoundUnlock(), []);

  return (
    <LanguageProvider>
      <ThemeProvider>
        <AuthProvider>
          <OneSignalIdentitySync />
          <NotificationSoundListener />
          <Outlet />
          <div className="fixed inset-x-2 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-3xl pointer-events-auto">
            <AnnouncementBanner />
          </div>
          <BottomNav />
          <Toaster richColors position="top-center" dir="auto" />
        </AuthProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
