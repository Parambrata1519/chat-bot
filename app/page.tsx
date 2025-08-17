"use client";
import React, { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";

type Role = "user" | "ai";

interface Message {
  id: number;
  role: Role;
  content: string;
}

interface GeminiPart {
  text?: string;
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiRequest {
  contents: GeminiContent[];
}

interface GeminiResponse {
  candidates?: {
    content?: {
      parts?: { text?: string }[];
    };
  }[];
}

declare global {
  interface Window {
    pdfjsLib: any;
  }
}

const API_KEY = process.env.NEXT_PUBLIC_API_KEY as string;

const Chat: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [pdfText, setPdfText] = useState<string>("");
  const [fileUploaded, setFileUploaded] = useState<boolean>(false);
  const messageEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const script = document.createElement("script");
    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js";
    script.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";
    };
    document.body.appendChild(script);
  }, []);

  const parsePDF = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async function () {
      const typedarray = new Uint8Array(this.result as ArrayBuffer);
      const pdf = await window.pdfjsLib.getDocument({ data: typedarray }).promise;
      let text = "";

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items.map((item: any) => item.str).join(" ");
        text += pageText + "\n";
      }

      console.log("Parsed PDF content:", text);
      setPdfText(text);
      setFileUploaded(true);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type === "application/pdf") {
      parsePDF(file);
    }
  };

  const handleSend = async (): Promise<void> => {
    const trimmed = input.trim();
    if (!trimmed) return;

    const userMessage: Message = {
      id: Date.now(),
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    const combinedContent =
      pdfText.trim() !== "" ? `${trimmed}\n\n[PDF Content]\n${pdfText}` : trimmed;

    try {
      const contents: GeminiRequest["contents"] = [
        ...messages.map((m) => ({
          role: (m.role === "user" ? "user" : "model") as "user" | "model",
          parts: [{ text: m.content }],
        })),
        {
          role: "user",
          parts: [{ text: combinedContent }],
        },
      ];

      const payload: GeminiRequest = { contents };

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        throw new Error(`API error: ${res.status}`);
      }

      const data: GeminiResponse = await res.json();
      const aiText =
        data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
        "⚠️ No valid response from AI.";

      const aiMessage: Message = {
        id: Date.now() + 1,
        role: "ai",
        content: aiText,
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (error) {
      console.error("Error fetching AI reply:", error);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 2,
          role: "ai",
          content: "⚠️ Failed to get response from AI.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  return (
    <div className="flex flex-col h-screen max-w-3xl mx-auto p-4 bg-white text-black">
      <h1 className="text-3xl font-bold mb-4 text-center">MyChatbot</h1>

      <Card className="flex-1 overflow-hidden bg-gray-50">
        <CardContent className="p-4 h-full">
          <ScrollArea className="h-full flex flex-col space-y-3 pr-2">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`max-w-[75%] px-4 py-2 rounded-xl text-sm md:text-base whitespace-pre-wrap shadow-sm ${
                  msg.role === "user"
                    ? "bg-blue-500 text-white self-end ml-auto"
                    : "bg-gray-200 text-black self-start"
                }`}
              >
                {msg.content}
              </div>
            ))}
            {fileUploaded && (
              <div className="bg-yellow-200 text-black px-4 py-2 rounded-xl text-sm shadow-sm self-end ml-auto">
                📄 1 file uploaded
              </div>
            )}
            {loading && (
              <div className="bg-gray-200 text-black px-4 py-2 rounded-xl text-sm shadow-sm self-start">
                Typing...
              </div>
            )}
            <div ref={messageEndRef} />
          </ScrollArea>
        </CardContent>
      </Card>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="mt-4 flex gap-2"
      >
        <Input
          type="file"
          accept="application/pdf"
          onChange={handleFileUpload}
          className="flex-1"
        />
      </form>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="mt-2 flex gap-2"
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your message..."
          className="flex-1"
        />
        <Button type="submit" disabled={loading}>
          Send
        </Button>
      </form>
    </div>
  );
};

export default Chat;
