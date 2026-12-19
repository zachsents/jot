// Host-provided collections: what the agent already fetched (a tool result).
// They are bound by name with @collection and are not part of any token count.

const temps: { min: number; c: number; sensor: string }[] = []
for (let m = 0; m <= 40; m += 2) {
  temps.push({ min: m, c: Math.round(Math.min(220, 25 + m * 18 - (m > 10 ? (m - 10) * 0.4 : 0)) + Math.sin(m) * 1.5), sensor: "nozzle" })
  temps.push({ min: m, c: Math.round(Math.min(65, 22 + m * 5) + Math.cos(m) * 0.8), sensor: "bed" })
  temps.push({ min: m, c: Math.round(Math.min(38, 22 + m * 0.6)), sensor: "chamber" })
}

export const DATA = {
  stays: [
    { id: "alfama", name: "Alfama Loft", area: "Alfama", rating: 4.9, price: 212, distance: 0.8, photo: "🏛️" },
    { id: "baixa", name: "Baixa Studio", area: "Baixa", rating: 4.6, price: 148, distance: 0.3, photo: "🛋️" },
    { id: "belem", name: "Belém River House", area: "Belém", rating: 4.8, price: 310, distance: 6.1, photo: "🌊" },
    { id: "chiado", name: "Chiado Rooftop", area: "Chiado", rating: 4.7, price: 265, distance: 0.6, photo: "🌇" },
    { id: "graca", name: "Graça Garden Flat", area: "Graça", rating: 4.5, price: 119, distance: 1.4, photo: "🌿" },
    { id: "principe", name: "Príncipe Real Suite", area: "Príncipe Real", rating: 4.95, price: 355, distance: 1.1, photo: "🏡" },
  ],
  todos: [
    { id: "t1", title: "Write the launch post", done: true, tag: "copy", tone: "info" },
    { id: "t2", title: "Record the demo video", done: false, tag: "video", tone: "warning" },
    { id: "t3", title: "Ship the pricing page", done: false, tag: "web", tone: "accent" },
    { id: "t4", title: "Email the beta list", done: false, tag: "email", tone: "positive" },
    { id: "t5", title: "Post in the forum", done: false, tag: "community", tone: "info" },
  ],
  temps,
}
