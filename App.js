import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Animated, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import Voice from '@react-native-voice/voice';

const API_URL = 'https://arif-assistant-api.syedarifshah987.workers.dev';
const WAKE_WORD = 'arif assistant';
const STOP_WORDS = ['baat na karo', 'baat mat karo', 'chup ho jao', 'chup', 'stop', 'band karo'];

export default function App() {
  const [messages, setMessages] = useState([
    { id: '1', text: 'Assalam o Alaikum Arif. Main sun raha hun. Mujhe bulane ke liye bas bolo - Arif Assistant', isUser: false }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [tasks, setTasks] = useState(['Arif ka kaam check karna', 'AI Agent ko test karna']);
  const scrollRef = useRef(null);
  const pulse = useRef(new Animated.Value(1)).current;
  const isActiveRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const restartTimer = useRef(null);

  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.15, duration: 1200, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 1200, useNativeDriver: true }),
    ])).start();
  }, []);

  useEffect(() => { scrollRef.current?.scrollToEnd({ animated: true }); }, [messages, loading]);

  // ---- BOLNA ----
  const speak = (text, cb) => {
    try {
      Speech.stop();
      isSpeakingRef.current = true;
      setSpeaking(true);
      Speech.speak(text, {
        language: 'ur-PK',
        rate: 0.95,
        onDone: () => { isSpeakingRef.current = false; setSpeaking(false); if (cb) cb(); },
        onStopped: () => { isSpeakingRef.current = false; setSpeaking(false); },
        onError: () => { isSpeakingRef.current = false; setSpeaking(false); },
      });
    } catch (e) { isSpeakingRef.current = false; setSpeaking(false); }
  };

  const stopSpeak = () => {
    try { Speech.stop(); } catch (e) {}
    setSpeaking(false);
    isSpeakingRef.current = false;
  };

  const addBotMsg = (text) => {
    setMessages(prev => [...prev, { id: (Date.now()+1).toString(), text, isUser: false }]);
  };

  // ---- ALWAYS LISTENING ----
  const startListening = async () => {
    try {
      if (isSpeakingRef.current) return;
      await Voice.start('ur-PK');
      setListening(true);
    } catch (e) {}
  };

  const stopListening = async () => {
    try { await Voice.stop(); } catch (e) {}
    setListening(false);
  };

  // Wake word check
  const checkWakeWord = (spoken) => {
    const t = spoken.toLowerCase();
    // Agar band karne ko bola
    if (STOP_WORDS.some(w => t.includes(w))) {
      if (isActiveRef.current) {
        isActiveRef.current = false;
        setIsActive(false);
        stopSpeak();
        addBotMsg('Theek hai Sir, main chup ho gaya. Jab zaroorat ho to bas bolo - Arif Assistant');
        speak('Theek hai Sir, main chup ho gaya');
      }
      return true;
    }
    // Agar wake word bola aur pehle se active nahi
    if (!isActiveRef.current && t.includes(WAKE_WORD)) {
      isActiveRef.current = true;
      setIsActive(true);
      addBotMsg('Ji Sir Bolo, main sun raha hun.');
      speak('Ji Sir Bolo, main sun raha hun');
      return true;
    }
    return false;
  };

  useEffect(() => {
    Voice.onSpeechResults = (e) => {
      const spoken = e.value?.[0] || '';
      if (!spoken) return;
      // Pehle wake word / stop word check karo
      const handled = checkWakeWord(spoken);
      if (handled) return;
      // Agar active hai to is baat ko normal message samjho
      if (isActiveRef.current) {
        sendMessage(spoken);
      }
    };
    Voice.onSpeechError = () => {
      setListening(false);
      // Dobara sunna shuru karo - hamesha sunta rahe
      if (restartTimer.current) clearTimeout(restartTimer.current);
      restartTimer.current = setTimeout(() => startListening(), 800);
    };
    Voice.onSpeechEnd = () => {
      setListening(false);
      if (restartTimer.current) clearTimeout(restartTimer.current);
      restartTimer.current = setTimeout(() => startListening(), 800);
    };

    // App khulte hi sunna shuru
    startListening();

    return () => {
      Voice.destroy().then(Voice.removeAllListeners);
      if (restartTimer.current) clearTimeout(restartTimer.current);
    };
  }, []);

  const doLocalTask = (text) => {
    const t = text.toLowerCase();
    if (t.includes('time') || t.includes('baj gaye')) {
      return 'Arif, abhi time hai: ' + new Date().toLocaleTimeString('ur-PK');
    }
    if (t.includes('date') || t.includes('tarikh')) {
      return 'Arif, aaj ki tarikh hai: ' + new Date().toLocaleDateString('ur-PK', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }
    if (t.includes('task add') || t.includes('yaad rakh') || t.includes('task likh')) {
      const newTask = text.replace(/task add|yaad rakh|task likh/gi, '').trim();
      if (newTask) { setTasks(prev => [...prev, newTask]); return 'Ho gaya Arif, maine task add kar diya: ' + newTask; }
    }
    if (t.includes('task dikhao') || t.includes('mere task')) {
      return tasks.length ? 'Arif, tumhare tasks ye hain: ' + tasks.join(', ') : 'Arif, abhi koi task nahi hai.';
    }
    return null;
  };

  const sendMessage = async (customText) => {
    const userText = (customText || input).trim();
    if (!userText || loading) return;
    const userMsg = { id: Date.now().toString(), text: userText, isUser: true };
    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInput('');
    setLoading(true);
    // Bolte waqt sunna band, warna apni awaz sun lega
    await stopListening();

    const local = doLocalTask(userText);
    if (local) {
      setTimeout(() => {
        addBotMsg(local);
        speak(local, () => startListening());
        setLoading(false);
      }, 500);
      return;
    }

    try {
      const apiMessages = newHistory.slice(-12).map(m => ({ role: m.isUser ? 'user' : 'assistant', content: m.text }));
      const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: apiMessages }) });
      const data = await res.json();
      const reply = data.reply || 'Sorry Arif, dobara bolo.';
      addBotMsg(reply);
      speak(reply, () => startListening());
    } catch (e) {
      addBotMsg('Internet ka masla hai Arif, dobara try karo.');
      startListening();
    }
    setLoading(false);
  };

  const quick = (txt) => sendMessage(txt);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: isActive ? '#00FF88' : '#FFAA00' }]} />
        <Text style={styles.headerTitle}>ARIF  •  AI AGENT</Text>
        <TouchableOpacity onPress={stopSpeak} style={styles.stop}><Text style={styles.stopTxt}>STOP</Text></TouchableOpacity>
      </View>

      <View style={styles.orbWrap}>
        <Animated.View style={[styles.orb, { transform: [{ scale: pulse }], borderColor: isActive ? '#00FF88' : '#00D4FF' }]}>
          <Text style={styles.orbBig}>AI</Text>
          <Text style={styles.orbSmall}>Agent</Text>
        </Animated.View>
        <Text style={styles.status}>
          {listening ? '🎤 SUN RAHA HUN...' : speaking ? '🔊 BOL RAHA HUN...' : loading ? '⚡ SOCH RAHA HUN...' : isActive ? '● ACTIVE - BOLO' : '● WAITING - BOLO "ARIF ASSISTANT"'}
        </Text>
        <Text style={styles.sub}>{isActive ? 'Active hai - ab baat karo' : 'Bulane ke liye bolo: Arif Assistant'}</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.quickRow}>
        <TouchableOpacity style={styles.chip} onPress={() => quick('Time kya hai?')}><Text style={styles.chipTxt}>🕒 Time</Text></TouchableOpacity>
        <TouchableOpacity style={styles.chip} onPress={() => quick('Aaj ki tarikh kya hai?')}><Text style={styles.chipTxt}>📅 Date</Text></TouchableOpacity>
        <TouchableOpacity style={styles.chip} onPress={() => quick('Mere task dikhao')}><Text style={styles.chipTxt}>✅ Tasks</Text></TouchableOpacity>
        <TouchableOpacity style={styles.chip} onPress={() => quick('Mere liye ek plan banao')}><Text style={styles.chipTxt}>📝 Plan</Text></TouchableOpacity>
        <TouchableOpacity style={styles.chip} onPress={() => quick('Mujhe motivate karo')}><Text style={styles.chipTxt}>🔥 Motivate</Text></TouchableOpacity>
      </ScrollView>

      <ScrollView ref={scrollRef} style={styles.chat} contentContainerStyle={{ padding: 15 }}>
        {messages.map((m) => (
          <View key={m.id} style={[styles.bubble, m.isUser ? styles.userBubble : styles.botBubble]}>
            <Text style={styles.who}>{m.isUser ? 'ARIF' : 'AI AGENT'}</Text>
            <Text style={[styles.msgText, m.isUser ? styles.userText : styles.botText]}>{m.text}</Text>
            {!m.isUser && <TouchableOpacity onPress={() => speak(m.text)}><Text style={styles.speak}>🔊 SUNO</Text></TouchableOpacity>}
          </View>
        ))}
        {loading && <View style={[styles.bubble, styles.botBubble]}><ActivityIndicator color="#00D4FF" /><Text style={styles.typing}>Agent soch raha hai...</Text></View>}
      </ScrollView>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.inputRow}>
          <View style={[styles.micBtn, { backgroundColor: listening ? '#00FF88' : '#FF2D55' }]}><Text style={styles.micTxt}>🎤</Text></View>
          <TextInput style={styles.input} value={input} onChangeText={setInput} placeholder="Arif, apna task likho ya bolo..." placeholderTextColor="#5A6A8A" multiline />
          <TouchableOpacity style={styles.sendBtn} onPress={() => sendMessage()}><Text style={styles.sendTxt}>➤</Text></TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020A1A' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 15, paddingTop: 45, borderBottomWidth: 1, borderBottomColor: '#0A2A4A' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  headerTitle: { flex: 1, color: '#00D4FF', fontWeight: 'bold', fontSize: 16, letterSpacing: 1 },
  stop: { borderWidth: 1, borderColor: '#FF4757', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 15 },
  stopTxt: { color: '#FF4757', fontWeight: 'bold', fontSize: 12 },
  orbWrap: { alignItems: 'center', paddingVertical: 18 },
  orb: { width: 130, height: 130, borderRadius: 65, backgroundColor: '#001E3D', borderWidth: 2, alignItems: 'center', justifyContent: 'center', shadowColor: '#00D4FF', shadowOpacity: 0.8, shadowRadius: 20, elevation: 10 },
  orbBig: { color: '#fff', fontSize: 38, fontWeight: 'bold', letterSpacing: 2 },
  orbSmall: { color: '#00D4FF', fontSize: 18, fontWeight: 'bold', letterSpacing: 1 },
  status: { color: '#00FF88', fontWeight: 'bold', marginTop: 12, fontSize: 12, textAlign: 'center', paddingHorizontal: 20 },
  sub: { color: '#8AA0BF', fontSize: 12, marginTop: 3 },
  quickRow: { maxHeight: 45, paddingHorizontal: 12 },
  chip: { backgroundColor: '#0A1F3D', borderWidth: 1, borderColor: '#00D4FF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, height: 36 },
  chipTxt: { color: '#fff', fontSize: 13, fontWeight: 'bold' },
  chat: { flex: 1, marginTop: 10 },
  bubble: { maxWidth: '88%', padding: 12, borderRadius: 14, marginBottom: 10 },
  userBubble: { backgroundColor: '#0066FF', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  botBubble: { backgroundColor: '#0A1F3D', alignSelf: 'flex-start', borderWidth: 1, borderColor: '#123A63', borderBottomLeftRadius: 4 },
  who: { fontSize: 10, fontWeight: 'bold', color: '#00D4FF', marginBottom: 4 },
  msgText: { fontSize: 15, lineHeight: 21 },
  userText: { color: '#fff' },
  botText: { color: '#EAF6FF' },
  typing: { color: '#8AA0BF', fontSize: 12, marginTop: 4 },
  speak: { color: '#00D4FF', fontSize: 12, fontWeight: 'bold', marginTop: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#020A1A', padding: 10, paddingBottom: 25, borderTopWidth: 1, borderTopColor: '#0A2A4A' },
  input: { flex: 1, backgroundColor: '#0A1F3D', borderRadius: 25, paddingHorizontal: 16, paddingVertical: 11, color: '#fff', fontSize: 15, borderWidth: 1, borderColor: '#123A63', maxHeight: 100 },
  sendBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#00D4FF', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  sendTxt: { color: '#020A1A', fontSize: 20, fontWeight: 'bold' },
  micBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  micTxt: { fontSize: 22 },
});
