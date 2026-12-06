"use client";

import { useEffect, useState } from "react";
import { LoginView } from "@/components/LoginView";
import { ToquioApp } from "@/components/ToquioApp";

export default function HomePage() {
  const [checked, setChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [usingDefaultPassword, setUsingDefaultPassword] = useState(false);

  async function checkSession() {
    try {
      const res = await fetch("/api/auth", { cache: "no-store" });
      const data = (await res.json()) as {
        authenticated?: boolean;
        usingDefaultPassword?: boolean;
      };
      setAuthenticated(Boolean(data.authenticated));
      setUsingDefaultPassword(Boolean(data.usingDefaultPassword));
    } finally {
      setChecked(true);
    }
  }

  useEffect(() => {
    void checkSession();
  }, []);

  if (!checked) {
    return (
      <div className="min-h-screen bg-[#060B14] flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <LoginView
        usingDefaultPassword={usingDefaultPassword}
        onSuccess={() => setAuthenticated(true)}
      />
    );
  }

  return <ToquioApp onLogout={() => setAuthenticated(false)} />;
}
