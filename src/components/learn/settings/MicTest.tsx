"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { listenMessage } from "@/lib/listen";
import { canRecord, startRecording, type Recorder } from "@/lib/record";
import { stopSpeaking } from "@/lib/speak";
import { MicMeter } from "../MicMeter";
import { Row } from "./shared";

const noop = () => () => {};

/** Say something and hear it back, to know the microphone works before a lesson needs it. Nothing leaves the device. */
export function MicTest() {
  const can = useSyncExternalStore(noop, canRecord, () => true);
  const [recording, setRecording] = useState(false);
  const [take, setTake] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(() => () => { if (take) URL.revokeObjectURL(take); }, [take]);
  useEffect(() => () => recorder.current?.cancel(), []);

  const test = async () => {
    stopSpeaking();
    player.current?.pause();
    setProblem(null);
    setTake(null);
    const r = startRecording();
    recorder.current = r;
    setRecording(true);
    const got = await r.done;
    recorder.current = null;
    setRecording(false);
    if (got.ok) setTake(URL.createObjectURL(got.rec.audio));
    else setProblem(got.reason === "silence" ? "We didn’t hear anything. Check that the right microphone is chosen and not muted, then try again." : listenMessage[got.reason]);
  };

  const hint = !can ? listenMessage.unsupported : recording ? "Say anything. It stops by itself when you go quiet." : problem ?? (take ? "We heard you. Play it back to check how you sound." : "Say a few words and hear them back. The recording stays on this device.");
  return (
    <Row label="Microphone test" hint={hint} live warn={!!problem}>
      {can && (
        <span className="flex flex-wrap items-center gap-2">
          {recording ? <Button variant="secondary" size="lg" onClick={() => recorder.current?.stop()}><Icon name="stop" size={18} /> Stop</Button>
            : <Button variant="secondary" size="lg" onClick={() => void test()}><Icon name="mic" size={18} /> {take || problem ? "Test again" : "Test it"}</Button>}
          {take && <Button size="lg" onClick={() => { const a = player.current; if (a) { a.currentTime = 0; void a.play().catch(() => {}); } }}><Icon name="play" size={18} /> Play it back</Button>}
        </span>
      )}
      {recording && <div className="w-full"><MicMeter /></div>}
      {take && <audio ref={player} src={take} preload="auto" />}
    </Row>
  );
}
