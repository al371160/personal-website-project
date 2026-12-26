import { useEffect } from "react";
import SentenceTree from "../components/SentenceTree";

export default function Tree({ onReady, onProgress }) {
  useEffect(() => { onProgress?.(100); onReady?.(); }, [onReady, onProgress]);
  return <main className="page-tree"><SentenceTree /></main>;
}
