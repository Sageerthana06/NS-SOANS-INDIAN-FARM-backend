import bcrypt from "bcryptjs";

export async function verifyAdminCredentials(
  email: string,
  password: string,
  configuredEmail: string,
  passwordHash: string,
): Promise<boolean> {
  const passwordMatches = await bcrypt.compare(password, passwordHash);
  return email.trim().toLowerCase() === configuredEmail.toLowerCase() && passwordMatches;
}
