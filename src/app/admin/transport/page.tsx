import { Container } from '@mui/material';
import TransportAdminView from '@/views/admin/transport';
import { buildAdminMetadata } from '@/lib/admin-metadata';

const PAGE_TITLE = 'حمل و نقل';

type SearchParams = Record<string, string | string[] | undefined>;

function resolveQueryParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export async function generateMetadata() {
  return buildAdminMetadata(PAGE_TITLE);
}

export default function Page({ searchParams }: { searchParams?: SearchParams }) {
  const q = resolveQueryParam(searchParams?.q);

  return (
    <Container maxWidth="lg" sx={{ py: 0 }}>
      <TransportAdminView q={q} />
    </Container>
  );
}
