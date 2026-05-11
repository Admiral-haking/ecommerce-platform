"use client"
import { Pagination } from "@mui/material";
import { useRouter } from "next/navigation"

export default function AppPagination({ page, pages }: { pages: number, page: number }) {
    const router = useRouter();

    return <Pagination
        count={pages}
        page={page}
        onChange={(_, p) => {
            const params = new URLSearchParams(window.location.search);

            params.delete("page")
            params.delete("add")

            params.append("page", p.toString())
            router.push(`?${params.toString()}`)
        }}
    />
}