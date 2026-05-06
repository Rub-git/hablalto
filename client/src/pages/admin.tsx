import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Mic, MicOff, Radio, Users, Copy, Check, Volume2, AlertCircle, CheckCircle2, WifiOff, RefreshCw, Globe } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { type SourceLanguage, SourceLanguages, sourceLanguageLabels } from "@shared/schema";

interface TranscriptionEntry {
  id: string;
  text: string;
  timestamp: Date;
}

type ConnectionStatus = "connected" | "disconnected" | "reconnecting";
type AudioStatus = "idle" | "capturing" | "processing" | "error";

export default function AdminPage() {
  const { toast } = useToast();
  const [isRecording, setIsRecording] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("disconnected");
  const [audioStatus, setAudioStatus] = useState<AudioStatus>("idle");
  const [lastError, setLastError] = useState<string | null>(null);
  const [sourceLanguage, setSourceLanguage] = useState<SourceLanguage>("en");
  const [viewerCount, setViewerCount] = useState(0);
  const [transcriptions, setTranscriptions] = useState<TranscriptionEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [chunksProcessed, setChunksProcessed] = useState(0);
  const [availableMics, setAvailableMics] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>("");
  const [silenceWarning, setSilenceWarning] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const recordingRef = useRef(false);
  const silenceCountRef = useRef(0);

  const viewerUrl = typeof window !== "undefined" 
    ? `${window.location.origin}/viewer` 
    : "";

  const connectWebSocket = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    
    ws.onopen = () => {
      setConnectionStatus("connected");
      setLastError(null);
      reconnectAttemptsRef.current = 0;
      ws.send(JSON.stringify({ type: "admin_join", sourceLanguage }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "viewer_count") {
        setViewerCount(data.count);
      } else if (data.type === "transcription_result") {
        setChunksProcessed(prev => prev + 1);
        setAudioStatus("capturing");
        setTranscriptions(prev => [{
          id: data.id,
          text: data.text,
          timestamp: new Date()
        }, ...prev].slice(0, 50));
      } else if (data.type === "error") {
        setLastError(data.message);
        setAudioStatus("error");
      } else if (data.type === "session_status" && data.sourceLanguage) {
        setSourceLanguage(data.sourceLanguage);
      }
    };

    ws.onclose = () => {
      setConnectionStatus("disconnected");
      if (recordingRef.current) {
        setConnectionStatus("reconnecting");
        const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 10000);
        reconnectAttemptsRef.current++;
        reconnectTimeoutRef.current = setTimeout(connectWebSocket, delay);
      }
    };

    ws.onerror = () => {
      setLastError("Error de conexión con el servidor");
    };

    socketRef.current = ws;
  }, [sourceLanguage]);

  useEffect(() => {
    connectWebSocket();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      socketRef.current?.close();
    };
  }, [connectWebSocket]);

  useEffect(() => {
    async function loadMics() {
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true }).then(s => s.getTracks().forEach(t => t.stop()));
        const devices = await navigator.mediaDevices.enumerateDevices();
        const mics = devices.filter(d => d.kind === 'audioinput' && d.deviceId);
        setAvailableMics(mics);
        if (mics.length > 0 && !selectedMicId) {
          setSelectedMicId(mics[0].deviceId);
        }
      } catch {
      }
    }
    loadMics();
  }, []);

  const updateAudioLevel = useCallback(() => {
    if (analyserRef.current && recordingRef.current) {
      const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
      const level = average / 255;
      setAudioLevel(level);
      if (level < 0.01) {
        silenceCountRef.current++;
        if (silenceCountRef.current > 180) {
          setSilenceWarning(true);
        }
      } else {
        silenceCountRef.current = 0;
        setSilenceWarning(false);
      }
      animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
    }
  }, []);

  const startRecording = async () => {
    try {
      setLastError(null);
      setSilenceWarning(false);
      silenceCountRef.current = 0;
      const audioConstraints = selectedMicId 
        ? { deviceId: { exact: selectedMicId } } as MediaTrackConstraints
        : {} as MediaTrackConstraints;
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: audioConstraints
      });
      streamRef.current = stream;

      const audioTracks = stream.getAudioTracks();
      console.log("Audio tracks:", audioTracks.length);
      if (audioTracks.length > 0) {
        const settings = audioTracks[0].getSettings();
        console.log("Track settings:", JSON.stringify(settings));
      }

      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }
      
      analyserRef.current = audioContext.createAnalyser();
      analyserRef.current.fftSize = 256;
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyserRef.current);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
        ? 'audio/webm;codecs=opus' 
        : 'audio/webm';
      console.log("Using MIME type:", mimeType);

      const startNewChunk = () => {
        if (!recordingRef.current || !streamRef.current) return;
        
        const recorder = new MediaRecorder(streamRef.current, { mimeType });
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = async (event) => {
          if (event.data.size > 0 && socketRef.current?.readyState === WebSocket.OPEN) {
            console.log(`MediaRecorder chunk: ${event.data.size} bytes`);
            setAudioStatus("processing");
            
            const reader = new FileReader();
            reader.onloadend = () => {
              if (reader.result && typeof reader.result === 'string') {
                const base64 = reader.result.split(',')[1];
                console.log(`Sending WebM chunk, base64 length: ${base64.length}`);
                
                socketRef.current?.send(JSON.stringify({
                  type: "audio_chunk",
                  audio: base64,
                  format: "webm"
                }));
                setChunksProcessed(prev => prev + 1);
                setAudioStatus("capturing");
              }
            };
            reader.readAsDataURL(event.data);
          }
        };

        recorder.onstop = () => {
          if (recordingRef.current) {
            startNewChunk();
          }
        };

        recorder.start();
        setTimeout(() => {
          if (recorder.state === "recording") {
            recorder.stop();
          }
        }, 2500);
      };

      recordingRef.current = true;
      startNewChunk();
      setIsRecording(true);
      setAudioStatus("capturing");
      setChunksProcessed(0);
      animationFrameRef.current = requestAnimationFrame(updateAudioLevel);

      toast({
        title: "Grabación iniciada",
        description: "El audio se está capturando y transcribiendo.",
      });
    } catch (error: any) {
      console.error("Failed to start recording:", error);
      const errorMsg = error.name === 'NotAllowedError' 
        ? "Permiso de micrófono denegado. En celular: ve a Configuración del navegador > Configuración del sitio > Micrófono y permite el acceso. En desktop: haz clic en el ícono del candado en la barra de direcciones y permite el micrófono."
        : error.name === 'NotFoundError'
        ? "No se encontró un micrófono. Conecta uno e intenta de nuevo."
        : error.name === 'NotReadableError'
        ? "El micrófono está siendo usado por otra aplicación. Cierra otras apps que usen el micrófono."
        : `Error al acceder al micrófono: ${error.message}`;
      setLastError(errorMsg);
      toast({
        title: "Error de micrófono",
        description: errorMsg,
        variant: "destructive",
      });
    }
  };

  const stopRecording = () => {
    recordingRef.current = false;
    setSilenceWarning(false);
    silenceCountRef.current = 0;
    
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "end_session" }));
    }
    
    setIsRecording(false);
    setAudioLevel(0);
    setAudioStatus("idle");

    toast({
      title: "Grabación detenida",
      description: "La sesión de traducción ha terminado.",
    });
  };

  const copyViewerLink = async () => {
    try {
      await navigator.clipboard.writeText(viewerUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({
        title: "Enlace copiado",
        description: "Comparte este enlace con la congregación.",
      });
    } catch {
      toast({
        title: "Error al copiar",
        description: "Por favor copia el enlace manualmente.",
        variant: "destructive",
      });
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case "connected": return "text-green-600 dark:text-green-400";
      case "reconnecting": return "text-yellow-600 dark:text-yellow-400";
      default: return "text-red-600 dark:text-red-400";
    }
  };

  const getConnectionStatusBg = () => {
    switch (connectionStatus) {
      case "connected": return "bg-green-100 dark:bg-green-900/30";
      case "reconnecting": return "bg-yellow-100 dark:bg-yellow-900/30";
      default: return "bg-red-100 dark:bg-red-900/30";
    }
  };

  const getConnectionStatusIcon = () => {
    switch (connectionStatus) {
      case "connected": return <CheckCircle2 className={`h-5 w-5 ${getConnectionStatusColor()}`} />;
      case "reconnecting": return <RefreshCw className={`h-5 w-5 ${getConnectionStatusColor()} animate-spin`} />;
      default: return <WifiOff className={`h-5 w-5 ${getConnectionStatusColor()}`} />;
    }
  };

  const getConnectionStatusText = () => {
    switch (connectionStatus) {
      case "connected": return "Conectado";
      case "reconnecting": return "Reconectando...";
      default: return "Desconectado";
    }
  };

  const getAudioStatusText = () => {
    switch (audioStatus) {
      case "capturing": return "Capturando audio";
      case "processing": return "Procesando...";
      case "error": return "Error";
      default: return "En espera";
    }
  };

  const handleSourceLanguageChange = (newLanguage: SourceLanguage) => {
    setSourceLanguage(newLanguage);
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ 
        type: "change_source_language", 
        sourceLanguage: newLanguage 
      }));
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <header className="text-center space-y-2">
          <div className="flex flex-row flex-wrap items-center justify-center gap-2">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
              Panel de Control
            </h1>
            <Badge variant="outline" className="text-xs">
              Multi-Idioma
            </Badge>
          </div>
          <p className="text-muted-foreground">
            Traducción en vivo para iglesias bilingües
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card data-testid="card-connection-status">
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`p-2 rounded-full ${getConnectionStatusBg()}`}>
                {getConnectionStatusIcon()}
              </div>
              <div>
                <p className="text-sm font-medium">Conexión</p>
                <p data-testid="text-connection-status" className={`text-sm ${getConnectionStatusColor()}`}>
                  {getConnectionStatusText()}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-viewer-count">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-full bg-primary/10">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium">Espectadores</p>
                <p data-testid="text-viewer-count" className="text-2xl font-bold text-primary">{viewerCount}</p>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-audio-status">
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`p-2 rounded-full ${isRecording ? "bg-red-100 dark:bg-red-900/30" : "bg-muted"}`}>
                <Volume2 className={`h-5 w-5 ${isRecording ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium">Audio</p>
                <p className="text-xs text-muted-foreground">{getAudioStatusText()}</p>
                <div className="h-2 bg-muted rounded-full mt-1 overflow-hidden">
                  <div 
                    className="h-full bg-primary transition-all duration-75 rounded-full"
                    style={{ width: `${audioLevel * 100}%` }}
                    data-testid="audio-level-bar"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="card-chunks-processed">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-full bg-primary/10">
                <Radio className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium">Fragmentos</p>
                <p data-testid="text-chunks-processed" className="text-2xl font-bold text-primary">{chunksProcessed}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {lastError && (
          <Card className="border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20" data-testid="card-error">
            <CardContent className="p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
              <div>
                <p className="text-sm font-medium text-red-600 dark:text-red-400">Error</p>
                <p className="text-sm text-red-600 dark:text-red-400" data-testid="text-error-message">{lastError}</p>
              </div>
            </CardContent>
          </Card>
        )}

        <Card data-testid="card-translation-controls">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Controles de Traducción</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="p-4 bg-muted/50 rounded-md space-y-3">
              <div className="flex flex-row flex-wrap items-center gap-3">
                <Globe className="h-5 w-5 text-primary" />
                <p className="text-sm text-muted-foreground">Idioma del pastor:</p>
                <Select 
                  value={sourceLanguage} 
                  onValueChange={(value) => handleSourceLanguageChange(value as SourceLanguage)}
                  disabled={isRecording}
                >
                  <SelectTrigger className="w-40" data-testid="select-source-language">
                    <SelectValue placeholder="Seleccionar idioma" />
                  </SelectTrigger>
                  <SelectContent>
                    {SourceLanguages.map((lang) => (
                      <SelectItem key={lang} value={lang}>
                        {sourceLanguageLabels[lang]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {availableMics.length > 1 && (
                <div className="flex flex-row flex-wrap items-center gap-3">
                  <Mic className="h-5 w-5 text-primary" />
                  <p className="text-sm text-muted-foreground">Micrófono:</p>
                  <Select 
                    value={selectedMicId} 
                    onValueChange={setSelectedMicId}
                    disabled={isRecording}
                  >
                    <SelectTrigger className="w-60" data-testid="select-microphone">
                      <SelectValue placeholder="Seleccionar micrófono" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableMics.map((mic) => (
                        <SelectItem key={mic.deviceId} value={mic.deviceId}>
                          {mic.label || `Micrófono ${mic.deviceId.substring(0, 8)}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Los espectadores pueden elegir su idioma de destino.
              </p>
            </div>

            {silenceWarning && (
              <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md flex items-start gap-3" data-testid="silence-warning">
                <AlertCircle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">No se detecta audio</p>
                  <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-1">
                    El micrófono no está captando sonido. Verifica que: (1) El micrófono correcto esté seleccionado, (2) No esté silenciado en la configuración del sistema, (3) Habla cerca del micrófono para probar.
                    {availableMics.length > 1 && " Prueba seleccionar otro micrófono de la lista."}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-row flex-wrap gap-4 items-center">
              <Button
                data-testid="button-toggle-recording"
                size="lg"
                onClick={isRecording ? stopRecording : startRecording}
                disabled={connectionStatus !== "connected"}
                className={`w-full sm:w-auto relative ${
                  isRecording 
                    ? "bg-red-600 hover:bg-red-700 text-white" 
                    : ""
                }`}
              >
                {isRecording && (
                  <span className="absolute inset-0 rounded-md bg-red-500 animate-pulse opacity-30" />
                )}
                {isRecording ? (
                  <>
                    <MicOff className="mr-2 h-5 w-5" />
                    Detener Traducción
                  </>
                ) : (
                  <>
                    <Mic className="mr-2 h-5 w-5" />
                    Iniciar Traducción
                  </>
                )}
              </Button>

              {isRecording && (
                <Badge variant="destructive" className="animate-pulse" data-testid="badge-live">
                  EN VIVO
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-share-link">
          <CardHeader className="pb-4 flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">Compartir con la Congregación</CardTitle>
            <Button
              data-testid="button-copy-link"
              variant="outline"
              size="sm"
              onClick={copyViewerLink}
            >
              {copied ? (
                <>
                  <Check className="mr-2 h-4 w-4" />
                  ¡Copiado!
                </>
              ) : (
                <>
                  <Copy className="mr-2 h-4 w-4" />
                  Copiar Enlace
                </>
              )}
            </Button>
          </CardHeader>
          <CardContent>
            <div className="p-3 bg-muted rounded-md font-mono text-sm break-all" data-testid="text-viewer-url">
              {viewerUrl}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Comparte este enlace con la congregación. Los subtítulos aparecerán automáticamente en español.
            </p>
          </CardContent>
        </Card>

        <Card data-testid="card-transcription">
          <CardHeader className="pb-4 flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">Transcripción en Vivo</CardTitle>
            {transcriptions.length > 0 && (
              <Badge variant="secondary">{transcriptions.length} mensajes</Badge>
            )}
          </CardHeader>
          <CardContent>
            <div className="h-64 overflow-y-auto space-y-2 bg-muted/50 rounded-md p-3" data-testid="transcription-list">
              {transcriptions.length === 0 ? (
                <div className="h-full flex items-center justify-center text-muted-foreground">
                  <p data-testid="text-no-transcriptions">Las transcripciones aparecerán aquí cuando inicie la grabación...</p>
                </div>
              ) : (
                transcriptions.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 bg-card rounded-md border"
                    data-testid={`transcription-entry-${entry.id}`}
                  >
                    <p className="text-sm text-foreground">{entry.text}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {entry.timestamp.toLocaleTimeString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <div className="text-center text-xs text-muted-foreground p-4 bg-muted/30 rounded-md">
          <p>Traducción Multi-Idioma • Optimizado para 20-30 espectadores</p>
        </div>
      </div>
    </div>
  );
}
