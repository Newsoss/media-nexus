import { useState } from 'react';
import Modal from './Modal';
import { request } from '../api';

export default function AuthModal({ onClose, onSuccess }) {
  const [register, setRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await request(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: { username, password } });
      onSuccess(result.user);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return <Modal title={register ? 'Регистрация' : 'Вход'} onClose={() => { if (!busy) onClose(); }}>
    <form className="card-form" onSubmit={submit}>
      <p className="muted">Войдите, чтобы публиковать идеи и связывать их с другими материалами.</p>
      <label>Логин<input autoFocus autoComplete="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_]+" value={username} onChange={event => setUsername(event.target.value)} disabled={busy} /></label>
      {register && <p className="muted">От 3 до 30 латинских букв, цифр или знаков _.</p>}
      <label>Пароль<input type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={8} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} /></label>
      {register && <p className="muted">Не менее 8 символов.</p>}
      {error && <p role="alert" className="error-message">{error}</p>}
      <div className="actions"><button type="button" disabled={busy} onClick={() => { setRegister(value => !value); setError(''); }}>{register ? 'Уже есть аккаунт' : 'Создать аккаунт'}</button>
        <button className="primary" disabled={busy}>{busy ? 'Подождите...' : register ? 'Зарегистрироваться' : 'Войти'}</button></div>
    </form>
  </Modal>;
}
