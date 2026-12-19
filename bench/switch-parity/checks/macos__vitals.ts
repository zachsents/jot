import { vitals } from "./_vitals"

// mac-a: no battery, no temperature sensor, so no fourth meter
export default vitals({
  name: "mac-a",
  meters: { CPU: ["21", "%", 4], Load: ["3.4", "", 7], "Disk free": ["25", "GB", 2], Memory: ["28", "%", 6], Pressure: ["", "", 1, 3], Swap: ["4.2", "GB", 14] },
})
