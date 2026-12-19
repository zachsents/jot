import { vitals } from "./_vitals"

// box-a: its CPU sensor is the fourth meter (38 of a critical 100 °C); 0.1 load lights one cell
export default vitals({
  name: "box-a",
  meters: { CPU: ["7", "%", 1], Load: ["0.1", "", 1], "Disk free": ["16", "GB", 1], Memory: ["26", "%", 5], Pressure: ["", "", 1, 3], Swap: ["1.0", "GB", 3], Temp: ["38", "°C", 8] },
  fourth: "Temp",
})
