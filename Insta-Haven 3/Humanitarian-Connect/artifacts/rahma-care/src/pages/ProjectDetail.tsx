import { useEffect } from "react";
import { useLocation } from "wouter";

// The deep, fully data-backed project detail now lives at /distributions/:id
// (the existing convoy page with real stages, photo confirmations and the
// public-ledger anchor). The old illustrative /projects/:slug page has been
// retired; send visitors to the real projects showcase.
export default function ProjectDetail() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setLocation("/projects", { replace: true });
  }, [setLocation]);
  return null;
}
