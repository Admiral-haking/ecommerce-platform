import type { Metadata } from "next";

import CartPageContent from "@/components/cart/CartPageContent";
import { generatePageMetadata } from "@/seo/services/metadataGenerator";
import { requireAuthenticatedUser } from "@/lib/require-auth";
import { BGFadeVideo } from "@/components/bg-fade";

export async function generateMetadata(): Promise<Metadata> {
    const { metadata } = await generatePageMetadata({ slug: "/cart" });
    return metadata;
}

export default async function Page() {
    await requireAuthenticatedUser("/cart");
    return <>

        <BGFadeVideo height="88vh" />
        <CartPageContent />;
    </>
}
