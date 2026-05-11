import type { Metadata } from "next";
import AppTheme from "@/theme";
import Layout from "@/layout";
import CartProvider from "@/components/cart/CartProvider";
import { AuthProvider, LoginProvider } from "@/auth";
import { Toaster } from 'sonner';
import dynamic from "next/dynamic";
import { loadSiteInfo } from "@/lib/cache";
import { resolveSiteBaseUrl, buildMediaUrl } from "@/seo/utils/url";
import { connectMongoose } from "@/lib/mongoose";


const ProgressBar = dynamic(() => import("@/components/progress"))

export async function generateMetadata(): Promise<Metadata> {
  const info = await loadSiteInfo();
  const title = info?.appName ?? 'Hippogriff';
  const description = info?.description ?? 'فروشگاه آنلاین';
  const base = resolveSiteBaseUrl();
  const logoId = info?.logo?.thumbId ?? info?.logo?.mobileId ?? info?.logo?.originalId;
  const logoUrl = logoId ? buildMediaUrl(String(logoId), base ?? undefined) : undefined;

  const metadata: Metadata = {
    title: {
      default: title,
      template: `%s | ${title}`,
    },
    description,
    openGraph: {
      title,
      description,
      siteName: title,
      url: base?.toString(),
      images: logoUrl ? [{ url: logoUrl, alt: title }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: logoUrl ? [logoUrl] : undefined,
    },
  };

  if (base) {
    metadata.metadataBase = base;
  }

  return metadata;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connectMongoose();

  const info = await loadSiteInfo();


  const logoField = info?.logo;
  const logoId = logoField
    ? String(logoField.thumbId ?? logoField.mobileId ?? logoField.originalId ?? '')
    : '';
  const logoSrc = logoId ? `/api/media/${logoId}` : null;

  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning >
      <head>
        {logoSrc && <link rel="icon" href={logoSrc} />}
      </head>
      <body style={{ padding: 0, margin: 0 }}>
        <AppTheme>
          <ProgressBar />
          <AuthProvider>
            <LoginProvider>
              <CartProvider>
                <Layout>
                  {children}
                </Layout>
              </CartProvider>
              <Toaster />
            </LoginProvider>
          </AuthProvider>
        </AppTheme>
      </body>
    </html>
  );
}
