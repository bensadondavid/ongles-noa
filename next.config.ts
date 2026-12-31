import { galleryHost } from "./lib/gallery";
import {NextConfig} from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
 
const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL(`https://${galleryHost}/**`)],
  },
  experimental: {
    globalNotFound: true,
  },
};
 
const withNextIntl = createNextIntlPlugin();
export default withNextIntl(nextConfig);