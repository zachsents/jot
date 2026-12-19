import { vitals } from "./_vitals"

// mac-b: its battery is the fourth meter; a load of 12.1 on 10 cores fills the bar
export default vitals({
  name: "mac-b",
  meters: { CPU: ["48", "%", 10], Load: ["12", "", 20], "Disk free": ["17", "GB", 1], Memory: ["25", "%", 5], Pressure: ["", "", 1, 3], Swap: ["0.0", "GB", 0], Battery: ["100", "%", 20] },
  fourth: "Battery",
})
