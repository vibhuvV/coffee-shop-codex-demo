export const contactFields = ['name', 'email', 'message'];

export function validateContactField(field, input) {
  const value = typeof input === 'string' ? input.trim() : '';
  switch (field) {
    case 'name':
      if (!value) return 'Enter your name.';
      if (value.length > 100) return 'Use 100 characters or fewer.';
      break;
    case 'email':
      if (!value) return 'Enter your email address.';
      if (value.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value)) {
        return 'Enter a valid email address.';
      }
      break;
    case 'message':
      if (value.length < 10) return 'Enter a message of at least 10 characters.';
      if (value.length > 3000) return 'Use 3,000 characters or fewer.';
      break;
  }
  return '';
}
