import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GraduationCap, Eye, EyeOff, Mail, Lock, LogIn, Loader2,
  Target, BarChart3, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const FEATURES = [
  { icon: Target,      title: 'Objetivos e indicadores',      text: 'Estructura completa del plan de desarrollo en un solo lugar.' },
  { icon: BarChart3,   title: 'Indicadores en línea',   text: 'Cálculo automático del avance a partir de las variables.' },
  { icon: ShieldCheck, title: 'Cambios con trazabilidad', text: 'Solicitudes revisadas por el líder y aprobadas por la administración.' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const [form, setForm]     = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const handleSubmit = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(form.email, form.password);
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Credenciales inválidas');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* Panel institucional (pantallas grandes) */}
      <aside className="hidden lg:flex lg:w-1/2 xl:w-[55%] relative overflow-hidden bg-gradient-to-br from-primary-700 via-primary-800 to-primary-900 text-white">
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-white/5" />
        <div className="absolute bottom-[-8rem] right-[-6rem] w-[28rem] h-[28rem] rounded-full bg-white/5" />
        <div className="absolute top-1/3 right-16 w-40 h-40 rounded-full border border-white/10" />

        <div className="relative z-10 flex flex-col justify-between w-full p-12 xl:p-16">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-white rounded-xl flex items-center justify-center shadow-lg">
              <GraduationCap size={24} className="text-primary-800" />
            </div>
            <span className="text-xl font-bold tracking-wide">SIGEPU</span>
          </div>

          <div className="max-w-lg">
            <h1 className="text-4xl xl:text-5xl font-bold leading-tight">
              Plan de Desarrollo Universitario
            </h1>
            <p className="mt-4 text-primary-100 text-lg">
              Gestione, haga seguimiento y reporte el avance institucional con información confiable.
            </p>

            <ul className="mt-10 space-y-5">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-start gap-4">
                  <div className="shrink-0 w-10 h-10 rounded-lg bg-white/10 ring-1 ring-white/20 flex items-center justify-center">
                    <Icon size={20} className="text-primary-100" />
                  </div>
                  <div>
                    <p className="font-semibold">{title}</p>
                    <p className="text-sm text-primary-200">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-primary-200">
            © {new Date().getFullYear()} Sistema de Gestión del Plan de Desarrollo Universitario
          </p>
        </div>
      </aside>

      {/* Formulario */}
      <main className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-primary-800 rounded-2xl shadow-lg mb-3">
              <GraduationCap size={30} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">SIGEPU</h1>
            <p className="text-gray-500 mt-1 text-sm">Sistema de Gestión del Plan de Desarrollo Universitario</p>
          </div>

          <div className="bg-white rounded-2xl shadow-sm ring-1 ring-gray-200 p-8">
            <h2 className="text-2xl font-semibold text-gray-900">Bienvenido</h2>
            <p className="text-sm text-gray-500 mt-1 mb-7">Ingrese con su cuenta institucional para continuar.</p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">Correo electrónico</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    autoFocus
                    className="input-field pl-10 py-2.5"
                    placeholder="Su correo institucional"
                    value={form.email}
                    onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">Contraseña</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    id="password"
                    type={showPwd ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    className="input-field pl-10 pr-10 py-2.5"
                    placeholder="Su contraseña"
                    value={form.password}
                    onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(v => !v)}
                    aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full btn-primary justify-center py-3 text-base shadow-sm"
              >
                {loading
                  ? <><Loader2 size={18} className="animate-spin" /> Verificando...</>
                  : <><LogIn size={18} /> Ingresar</>}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-gray-400 mt-6">
            ¿Problemas para ingresar? Comuníquese con el administrador del sistema.
          </p>
        </div>
      </main>
    </div>
  );
}
