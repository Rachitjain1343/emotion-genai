// A production bundle must never ship the emulator loopback URL.
module.exports = ({ config }) => {
  if (process.env.EAS_BUILD_PROFILE === "production") {
    const url = new URL(process.env.EXPO_PUBLIC_API_URL || "http://localhost");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      ["localhost", "10.0.2.2", "127.0.0.1", "[::1]"].includes(url.hostname)
    ) {
      throw new Error(
        "Configure EXPO_PUBLIC_API_URL with the deployed HTTPS API origin",
      );
    }
  }
  return config;
};
