export function sanitizeLeanDoc(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const ret = { ...doc };
  if (ret._id !== undefined) {
    ret.id = String(ret._id);
    delete ret._id;
  }
  delete ret.__v;
  delete ret.passwordHash;
  delete ret.totpSecretEncrypted;
  delete ret.encryptedPayload;
  delete ret.passwordResetTokenHash;
  delete ret.passwordResetExpiresAt;
  delete ret.passwordResetAttempts;
  delete ret.passwordChangeCodeHash;
  delete ret.passwordChangeCodeExpiresAt;
  delete ret.passwordChangeAttempts;
  if (ret.emailSettings && typeof ret.emailSettings === 'object') {
    const hasPass = Boolean(ret.emailSettings.smtpPassEncrypted);
    ret.emailSettings = {
      ...ret.emailSettings,
      hasSmtpPassword: hasPass,
    };
    delete ret.emailSettings.smtpPassEncrypted;
  }
  return ret;
}

export function toJsonPlugin(schema) {
  const transform = (_doc, ret) => sanitizeLeanDoc(ret);

  schema.set('toJSON', { virtuals: true, transform });
  schema.set('toObject', { virtuals: true, transform });
}
