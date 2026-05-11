import { Box } from "@mui/material";
import AdminHeaderDesktop from "./core/admin-header";
import AdminDrawer from "./core/admin-drawer";

export function LayoutAdmin({ children }: ChildrenProps) {
    return <Box position="relative">
        <Box sx={{
            pt: { xs: 0, md: 12 },
        }}>
            {children}
        </Box>
        <AdminHeaderDesktop />
        <AdminDrawer />
    </Box>
}
