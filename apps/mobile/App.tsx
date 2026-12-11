import React from "react";
import { SafeAreaView, ScrollView, Text, View, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";

const actions = [
  ["My Jobs", "View today's assigned roofing projects"],
  ["Time Clock", "Clock in, clock out and review hours"],
  ["Site Photos", "Capture and upload job photographs"],
  ["Plans & Documents", "Open drawings and site paperwork"],
];

export default function App() {
  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>ROOFING WORKFORCE</Text>
          <Text style={styles.title}>RoofCore</Text>
          <Text style={styles.subtitle}>Your jobs. Your team. One place.</Text>
        </View>
        {actions.map(([title, description]) => (
          <View key={title} style={styles.card}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Text style={styles.cardDescription}>{description}</Text>
          </View>
        ))}
        <Text style={styles.note}>Initial mobile interface — sign-in, job data and offline sync are upcoming.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f4f6f8" },
  content: { padding: 20, gap: 14 },
  hero: { backgroundColor: "#172d40", padding: 24, borderRadius: 16, marginBottom: 8 },
  eyebrow: { color: "#b9cbd9", letterSpacing: 2, fontSize: 11 },
  title: { color: "white", fontSize: 32, fontWeight: "700", marginTop: 8 },
  subtitle: { color: "#d5e3ed", marginTop: 4 },
  card: { backgroundColor: "white", borderRadius: 12, padding: 20, borderWidth: 1, borderColor: "#e1e6eb" },
  cardTitle: { fontSize: 18, fontWeight: "600", color: "#17212b" },
  cardDescription: { color: "#617080", marginTop: 6 },
  note: { color: "#697887", fontSize: 12, marginTop: 8 },
});
