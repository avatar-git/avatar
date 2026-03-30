/**
 * Branded QR code generator for avatar sharing links.
 *
 * Uses qr-code-styling (dynamically imported to avoid SSR issues)
 * to produce a PNG QR code with Morphaze brand colours.
 */

export interface AvatarQROptions {
  /** QR image size in pixels (default: 300) */
  size?: number;
  /** Dot colour (default: Morphaze purple #8B5CF6) */
  dotColor?: string;
  /** Background colour (default: dark #060e20) */
  bgColor?: string;
  /** Optional centre logo as a data-URL or hosted URL */
  logoUrl?: string;
}

/**
 * Generates a branded QR code PNG for the given avatar URL.
 *
 * @param avatarUrl The URL to encode (e.g. a public share link).
 * @param options   Visual customisation.
 * @returns A PNG Blob of the QR code.
 */
export async function generateAvatarQR(
  avatarUrl: string,
  options?: AvatarQROptions,
): Promise<Blob> {
  const size = options?.size ?? 300;
  const dotColor = options?.dotColor ?? '#8B5CF6';
  const bgColor = options?.bgColor ?? '#060e20';

  // Dynamic import keeps this out of the SSR bundle
  const QRCodeStyling = (await import('qr-code-styling')).default;

  const qr = new QRCodeStyling({
    width: size,
    height: size,
    data: avatarUrl,
    dotsOptions: { color: dotColor, type: 'rounded' },
    backgroundOptions: { color: bgColor },
    cornersSquareOptions: { color: dotColor, type: 'extra-rounded' },
    cornersDotOptions: { color: dotColor },
    ...(options?.logoUrl
      ? {
          image: options.logoUrl,
          imageOptions: { crossOrigin: 'anonymous', margin: 4 },
        }
      : {}),
  });

  const blob = await qr.getRawData('png');
  if (!blob) {
    throw new Error('QR code generation returned null — check input data.');
  }
  return blob;
}
