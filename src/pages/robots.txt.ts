"use server"
import type { GetServerSideProps } from 'next';
import type { IncomingMessage } from 'http';

import { resolveSiteBaseUrl } from '@/seo/utils/url';

const Robots = () => null;

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function deriveRequestBase(req: IncomingMessage): URL {
  const envBase = resolveSiteBaseUrl();
  if (envBase) {
    return envBase;
  }

  const forwardedHost = headerValue(req.headers['x-forwarded-host']);
  const host = forwardedHost ?? headerValue(req.headers.host);
  const forwardedProto = headerValue(req.headers['x-forwarded-proto']);
  const protocol = forwardedProto ?? 'https';

  if (host) {
    try {
      return new URL(`${protocol}://${host}`);
    } catch {
      // fall through to default
    }
  }

  return new URL('https://localhost');
}

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  const baseUrl = deriveRequestBase(req);
  const sitemapUrl = new URL('/sitemap.xml', baseUrl).toString();

  const lines = ['User-agent: *', 'Allow: /', `Sitemap: ${sitemapUrl}`];

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.write(lines.join('\n'));
  res.end();

  return { props: {} };
};

export default Robots;
