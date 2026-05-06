import { useState, useEffect, useRef, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Radio, Languages, Wifi, WifiOff, AlertTriangle, RefreshCw, Globe } from "lucide-react";
import { type Subtitle, type TargetLanguage, type SourceLanguage, TargetLanguages, targetLanguageLabels, sourceLanguageLabels } from "@shared/schema";

type ConnectionStatus = "connected" | "disconnected" | "reconnecting";

export default function ViewerPage() {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("disconnected");
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [subtitles, setSubtitles] = useState<Subtitle[]>([]);
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>("es");
  const [sourceLanguage, setSourceLanguage] = useState<SourceLanguage>("en");

  const socketRef = useRef<WebSocket | null>(null);
  const subtitlesEndRef = useRef<HTMLDivElement>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const targetLanguageRef = useRef<TargetLanguage>("es");

  const connectWebSocket = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    
    ws.onopen = () => {
      setConnectionStatus("connected");
      reconnectAttemptsRef.current = 0;
      ws.send(JSON.stringify({ type: "viewer_join", targetLanguage: targetLanguageRef.current }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.type === "session_status") {
        setIsSessionActive(data.active);
        if (data.sourceLanguage) {
          setSourceLanguage(data.sourceLanguage);
        }
      } else if (data.type === "subtitle") {
        const subtitle: Subtitle = {
          id: data.id,
          originalText: data.originalText,
          translatedText: data.translatedText,
          targetLanguage: data.targetLanguage,
          timestamp: data.timestamp
        };
        
        setSubtitles(prev => [...prev, subtitle].slice(-30));
      } else if (data.type === "language_changed") {
        setTargetLanguage(data.targetLanguage);
        targetLanguageRef.current = data.targetLanguage;
      }
    };

    ws.onclose = () => {
      setConnectionStatus("reconnecting");
      const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 10000);
      reconnectAttemptsRef.current++;
      reconnectTimeoutRef.current = setTimeout(connectWebSocket, delay);
    };

    ws.onerror = () => {
      setConnectionStatus("disconnected");
    };

    socketRef.current = ws;
  }, []);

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
    subtitlesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [subtitles]);

  const handleLanguageChange = (newLanguage: TargetLanguage) => {
    setTargetLanguage(newLanguage);
    targetLanguageRef.current = newLanguage;
    setSubtitles([]);
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ 
        type: "change_language", 
        targetLanguage: newLanguage 
      }));
    }
  };

  const getStatusIcon = () => {
    switch (connectionStatus) {
      case "connected":
        return <Wifi className="h-4 w-4" />;
      case "reconnecting":
        return <RefreshCw className="h-4 w-4 animate-spin" />;
      default:
        return <WifiOff className="h-4 w-4" />;
    }
  };

  const getStatusText = () => {
    switch (connectionStatus) {
      case "connected": return "Conectado";
      case "reconnecting": return "Reconectando...";
      default: return "Desconectado";
    }
  };

  const getStatusColor = () => {
    switch (connectionStatus) {
      case "connected": return "text-green-400 border-green-400";
      case "reconnecting": return "text-yellow-400 border-yellow-400";
      default: return "text-red-400 border-red-400";
    }
  };

  const recentSubtitles = subtitles.slice(-4);

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <div className="bg-yellow-600 text-black text-center py-2 px-4" data-testid="warning-banner">
        <div className="flex flex-row flex-wrap items-center justify-center gap-2 text-sm font-medium">
          <AlertTriangle className="h-4 w-4" />
          <span>Subtítulos automáticos. Pueden contener errores.</span>
        </div>
      </div>

      <header className="sticky top-0 z-50 bg-black/95 backdrop-blur border-b border-gray-800">
        <div className="max-w-4xl mx-auto px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-row flex-wrap items-center gap-3">
              <Languages className="h-6 w-6 text-blue-400" />
              <h1 className="text-lg font-semibold">Subtítulos en Vivo</h1>
            </div>
            <div className="flex flex-row flex-wrap items-center gap-2">
              <Badge variant="outline" className={getStatusColor()} data-testid="badge-connection">
                {getStatusIcon()}
                <span className="ml-1">{getStatusText()}</span>
              </Badge>
              {isSessionActive && (
                <Badge className="bg-red-600 text-white animate-pulse" data-testid="badge-live">
                  <Radio className="h-3 w-3 mr-1" />
                  EN VIVO
                </Badge>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="bg-gray-900 border-b border-gray-800 py-3 px-4">
        <div className="max-w-4xl mx-auto flex flex-row flex-wrap items-center justify-center gap-3">
          <Globe className="h-5 w-5 text-blue-400" />
          <span className="text-sm text-gray-400">Ver en:</span>
          <Select 
            value={targetLanguage} 
            onValueChange={(value) => handleLanguageChange(value as TargetLanguage)}
          >
            <SelectTrigger className="w-36 bg-gray-800 border-gray-700 text-white" data-testid="select-target-language">
              <SelectValue placeholder="Idioma" />
            </SelectTrigger>
            <SelectContent className="bg-gray-800 border-gray-700">
              {TargetLanguages.map((lang) => (
                <SelectItem 
                  key={lang} 
                  value={lang}
                  className="text-white hover:bg-gray-700 focus:bg-gray-700"
                >
                  {targetLanguageLabels[lang]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <main className="flex-1 flex flex-col">
        <div className="flex-1 max-w-4xl mx-auto w-full px-4 py-6 flex flex-col">
          <Card className="flex-1 flex flex-col min-h-[60vh] bg-gray-900 border-gray-800" data-testid="card-subtitle-display">
            <CardContent className="flex-1 p-0 flex flex-col justify-end">
              {connectionStatus === "disconnected" ? (
                <div className="flex-1 flex items-center justify-center p-8">
                  <div className="text-center space-y-4">
                    <WifiOff className="h-16 w-16 mx-auto text-gray-500" />
                    <div>
                      <p className="text-2xl font-medium text-gray-400" data-testid="text-disconnected">
                        Conectando...
                      </p>
                      <p className="text-gray-500 mt-2">
                        Esperando conexión con el servidor
                      </p>
                    </div>
                  </div>
                </div>
              ) : connectionStatus === "reconnecting" ? (
                <div className="flex-1 flex items-center justify-center p-8">
                  <div className="text-center space-y-4">
                    <RefreshCw className="h-16 w-16 mx-auto text-yellow-500 animate-spin" />
                    <div>
                      <p className="text-2xl font-medium text-yellow-400" data-testid="text-reconnecting">
                        Reconectando...
                      </p>
                      <p className="text-gray-500 mt-2">
                        No recargue la página
                      </p>
                    </div>
                  </div>
                </div>
              ) : !isSessionActive ? (
                <div className="flex-1 flex items-center justify-center p-8">
                  <div className="text-center space-y-4">
                    <div className="p-6 rounded-full bg-gray-800 inline-block">
                      <Languages className="h-16 w-16 text-gray-500" />
                    </div>
                    <div>
                      <p className="text-2xl font-medium text-gray-300" data-testid="text-waiting">
                        Esperando Traducción
                      </p>
                      <p className="text-gray-500 mt-2">
                        La sesión comenzará pronto
                      </p>
                    </div>
                  </div>
                </div>
              ) : recentSubtitles.length > 0 ? (
                <div className="flex-1 flex flex-col justify-end p-6 space-y-4" data-testid="subtitle-display-area">
                  {recentSubtitles.map((subtitle, index) => {
                    const isLatest = index === recentSubtitles.length - 1;
                    const isSecondLatest = index === recentSubtitles.length - 2;
                    const opacity = isLatest ? 1 : isSecondLatest ? 0.7 : 0.4;
                    const fontSize = isLatest 
                      ? "text-2xl sm:text-3xl lg:text-4xl" 
                      : isSecondLatest 
                        ? "text-xl sm:text-2xl lg:text-3xl"
                        : "text-lg sm:text-xl lg:text-2xl";
                    
                    return (
                      <div
                        key={subtitle.id}
                        className={`text-center transition-all duration-500 ${fontSize}`}
                        style={{ 
                          opacity,
                          textShadow: isLatest ? "0 2px 4px rgba(0,0,0,0.5)" : "none"
                        }}
                        data-testid={`subtitle-${subtitle.id}`}
                      >
                        <p className={`font-bold leading-relaxed ${isLatest ? "text-white" : "text-gray-300"}`}>
                          {subtitle.translatedText}
                        </p>
                      </div>
                    );
                  })}
                  <div ref={subtitlesEndRef} />
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8">
                  <div className="text-center space-y-4">
                    <div className="flex flex-row flex-wrap justify-center gap-3">
                      <span className="w-3 h-3 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-3 h-3 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-3 h-3 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                    <p className="text-xl text-gray-400" data-testid="text-listening">
                      Escuchando...
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="text-center py-4">
            <p className="text-sm text-gray-500" data-testid="text-viewing-language">
              {sourceLanguageLabels[sourceLanguage]} → <span className="font-medium text-gray-300">{targetLanguageLabels[targetLanguage]}</span>
            </p>
          </div>
        </div>
      </main>

      <footer className="bg-black border-t border-gray-800 py-3 px-4 text-center">
        <p className="text-xs text-gray-600">
          Traducción automática multi-idioma para iglesias
        </p>
      </footer>
    </div>
  );
}
