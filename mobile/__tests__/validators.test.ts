import { formatFileSize, getFullName, getInitials } from '@/utils/formatters';
import {
  validateEmail,
  validateMessageBody,
  validatePassword,
  validateProfileName,
} from '@/utils/validators';

describe('validators', () => {
  it('valide les adresses email', () => {
    expect(validateEmail('')).not.toBeNull();
    expect(validateEmail('invalide')).not.toBeNull();
    expect(validateEmail('demo.cadre@ged-exemple.local')).toBeNull();
  });

  it('aligne la politique de mot de passe sur le backend', () => {
    expect(validatePassword('faible')).not.toBeNull();
    expect(validatePassword('SANSCHIFFRE')).not.toBeNull();
    expect(validatePassword('sansmajuscule1')).not.toBeNull();
    expect(validatePassword('PassWord9')).toBeNull();
  });

  it('valide le profil et le contenu des messages', () => {
    expect(validateProfileName('   ', 'Prenom')).not.toBeNull();
    expect(validateProfileName('A'.repeat(101), 'Prenom')).not.toBeNull();
    expect(validateProfileName('Youssef', 'Prenom')).toBeNull();

    expect(validateMessageBody('   ')).not.toBeNull();
    expect(validateMessageBody('x'.repeat(4001))).not.toBeNull();
    expect(validateMessageBody('Message valide')).toBeNull();
  });
});

describe('formatters', () => {
  it('formate les tailles de fichiers et les identites', () => {
    expect(formatFileSize(0)).toBe('0 o');
    expect(formatFileSize(512)).toBe('512 o');
    expect(formatFileSize(2048)).toBe('2.0 Ko');
    expect(getInitials('Youssef', 'El Mansouri')).toBe('YE');
    expect(getFullName('Youssef', 'El Mansouri', 'a@b.c')).toBe('Youssef El Mansouri');
    expect(getFullName(null, null, 'a@b.c')).toBe('a@b.c');
  });
});
