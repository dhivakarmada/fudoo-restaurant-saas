/** Where the customer ordering app lives. Table QR codes encode `${CUSTOMER_URL}/t/<token>`.
 *  For phones on your Wi-Fi, set NEXT_PUBLIC_CUSTOMER_URL to your computer’s LAN address (e.g. http://192.168.1.20:3000). */
export const CUSTOMER_URL = process.env.NEXT_PUBLIC_CUSTOMER_URL ?? "http://localhost:3000";
export const WEBSITE_URL = process.env.NEXT_PUBLIC_WEBSITE_URL ?? "http://localhost:3006";
