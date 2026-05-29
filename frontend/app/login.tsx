import { View, Text, StyleSheet, TouchableOpacity, ImageBackground, ActivityIndicator } from "react-native";
import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/theme/colors";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { LinearGradient } from "expo-linear-gradient";

export default function Login() {
  const { signIn } = useAuth();
  const [loading, setLoading] = useState(false);

  const handle = async () => {
    setLoading(true);
    try {
      await signIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <ImageBackground
      source={{ uri: "https://images.pexels.com/photos/32151743/pexels-photo-32151743.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" }}
      style={styles.bg}
      testID="login-screen"
    >
      <LinearGradient
        colors={["rgba(253,252,248,0.4)", "rgba(253,252,248,0.85)", "rgba(253,252,248,1)"]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.content}>
        <View style={styles.brandBlock}>
          <Text style={styles.overline} testID="brand-tagline">A MODERN WEDDING PLANNER</Text>
          <Text style={styles.brand}>Shaadi{"\n"}Stories.</Text>
          <Text style={styles.sub}>
            Plan every ceremony with calm. Track events, budgets and to-dos — together.
          </Text>
        </View>

        <View style={styles.card} testID="login-card">
          <TouchableOpacity
            style={styles.googleBtn}
            onPress={handle}
            disabled={loading}
            testID="google-signin-button"
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="logo-google" size={20} color="#fff" style={{ marginRight: 10 }} />
                <Text style={styles.googleText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>
          <Text style={styles.legal}>
            By continuing, you agree to our gentle terms and privacy policy.
          </Text>
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1 },
  content: { flex: 1, justifyContent: "space-between", paddingHorizontal: 28, paddingTop: 120, paddingBottom: 48 },
  brandBlock: { gap: 14 },
  overline: { color: colors.textMuted, letterSpacing: 3, fontSize: 11, fontWeight: "600" },
  brand: { fontSize: 56, lineHeight: 60, color: colors.text, fontWeight: "300", letterSpacing: -1.2 },
  sub: { color: colors.textMuted, fontSize: 15, lineHeight: 22, marginTop: 8, maxWidth: 320 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    gap: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 4,
  },
  googleBtn: {
    height: 56,
    borderRadius: 999,
    backgroundColor: colors.text,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  googleText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  legal: { color: colors.textMuted, fontSize: 11, textAlign: "center", lineHeight: 16 },
});
