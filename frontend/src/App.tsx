import { useEffect, useState } from "react";
import { Routes, Route, NavLink, Navigate, Link } from "react-router-dom";
import StudentListPage from "./pages/StudentListPage";
import StudentFormPage from "./pages/StudentFormPage";
import StudentImportPage from "./pages/StudentImportPage";
import AssignmentsPage from "./pages/AssignmentsPage";
import StatsPage from "./pages/StatsPage";
import GradeGridPage from "./pages/GradeGridPage";
import GroupsPage from "./pages/GroupsPage";
import SettingsPage from "./pages/SettingsPage";
import { SettingsProvider, useFeatures } from "./settingsContext";
import { CoursesProvider } from "./coursesContext";
import { getEffectiveTheme, getStoredTheme, setTheme, type Theme } from "./theme";

function ThemeToggle() {
  const [theme, setThemeState] = useState<Theme>(getEffectiveTheme);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    function handleSystemChange() {
      if (!getStoredTheme()) setThemeState(getEffectiveTheme());
    }
    mq.addEventListener("change", handleSystemChange);
    return () => mq.removeEventListener("change", handleSystemChange);
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setThemeState(next);
  }

  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={toggle}
      aria-label={theme === "dark" ? "Byt till ljust läge" : "Byt till mörkt läge"}
      title={theme === "dark" ? "Byt till ljust läge" : "Byt till mörkt läge"}
    >
      {theme === "dark" ? "☀️" : "🌙"}
    </button>
  );
}

// Shown instead of a page whose feature is switched off in Inställningar
// (e.g. an old bookmark to /betyg).
function FeatureOff({ name }: { name: string }) {
  return (
    <p className="empty-state">
      {name} är avstängt. Du kan slå på det under <Link to="/installningar">Inställningar</Link>.
    </p>
  );
}

function navClass({ isActive }: { isActive: boolean }) {
  return isActive ? "active" : undefined;
}

function AppShell() {
  const { features } = useFeatures();
  const showStatistics = features.statistics && features.grading;

  return (
    <>
      <header className="app-header">
        <NavLink to="/" className="brand">
          Elevdokumentation
        </NavLink>
        <nav className="app-nav">
          <NavLink to="/" end className={navClass}>
            Elever
          </NavLink>
          {features.groups && (
            <NavLink to="/grupper" className={navClass}>
              Grupper
            </NavLink>
          )}
          {features.grading && (
            <NavLink to="/betyg" className={navClass}>
              Betyg
            </NavLink>
          )}
          <NavLink to="/kurser" className={navClass}>
            Kurser
          </NavLink>
          {showStatistics && (
            <NavLink to="/statistik" className={navClass}>
              Statistik
            </NavLink>
          )}
          <NavLink
            to="/installningar"
            className={({ isActive }) => (isActive ? "nav-icon active" : "nav-icon")}
            aria-label="Inställningar"
            title="Inställningar"
          >
            ⚙
          </NavLink>
          <ThemeToggle />
        </nav>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<StudentListPage />} />
          <Route path="/students/new" element={<StudentFormPage />} />
          <Route path="/students/import" element={<StudentImportPage />} />
          <Route path="/students/:id/edit" element={<StudentFormPage />} />
          <Route path="/grupper" element={features.groups ? <GroupsPage /> : <FeatureOff name="Grupper" />} />
          <Route path="/betyg" element={features.grading ? <GradeGridPage /> : <FeatureOff name="Betyg i appen" />} />
          <Route path="/kurser" element={<AssignmentsPage />} />
          <Route path="/uppgifter" element={<Navigate to="/kurser" replace />} />
          <Route path="/statistik" element={showStatistics ? <StatsPage /> : <FeatureOff name="Statistik" />} />
          <Route path="/installningar" element={<SettingsPage />} />
        </Routes>
      </main>
      <footer className="app-footer">v{__APP_VERSION__}</footer>
    </>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <CoursesProvider>
        <AppShell />
      </CoursesProvider>
    </SettingsProvider>
  );
}
