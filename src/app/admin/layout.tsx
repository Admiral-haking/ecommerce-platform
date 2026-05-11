import AdminLayoutWrapper from "@/layout/admin/admin-layout-wrapper";

export default function Layout({ children }: ChildrenProps) {
    return <AdminLayoutWrapper>
        {children}
    </AdminLayoutWrapper>
}
