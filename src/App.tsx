import { Navigate, Route, Routes } from 'react-router-dom';
import { useLocation, useSettings } from './store';
import { Onboarding } from './pages/Onboarding';
import { Home } from './pages/Home';
import { Sunnah } from './pages/Sunnah';
import { Hadits } from './pages/Hadits';
import { Settings } from './pages/Settings';
import { Reminder } from './pages/Reminder';
import { Privacy } from './pages/Privacy';

export default function App() {
  const { location, save } = useLocation();
  const { settings, update } = useSettings();

  return (
    <Routes>
      <Route path="/onboarding" element={<Onboarding onSave={save} />} />
      <Route path="/" element={location ? <Home location={location} settings={settings} /> : <Navigate to="/onboarding" replace />} />
      <Route path="/sunnah" element={<Sunnah location={location} />} />
      <Route path="/hadits" element={<Hadits />} />
      <Route
        path="/pengingat"
        element={location ? <Reminder location={location} settings={settings} /> : <Navigate to="/onboarding" replace />}
      />
      <Route path="/privasi" element={<Privacy />} />
      <Route
        path="/pengaturan"
        element={<Settings location={location} settings={settings} onSaveLocation={save} onUpdateSettings={update} />}
      />
    </Routes>
  );
}
