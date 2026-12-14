import { useEffect, useState } from "react";
import { getSimpleFINStatus } from "../services/api";
import { Button } from "./ui/button";
import SimpleFINSyncModal from "./SimpleFINSyncModal";
import { RefreshCw } from "lucide-react";

interface Props {
  onSynced: () => void;
}

/** Renders a "Sync bank" button only when the user has connected SimpleFIN. */
export default function SimpleFINSyncButton({ onSynced }: Props) {
  const [connected, setConnected] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    getSimpleFINStatus()
      .then((s) => setConnected(s.connected))
      .catch(() => setConnected(false));
  }, []);

  if (!connected) return null;

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="gap-2">
        <RefreshCw className="w-4 h-4" />
        Sync Bank
      </Button>
      <SimpleFINSyncModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onSynced={onSynced}
      />
    </>
  );
}
