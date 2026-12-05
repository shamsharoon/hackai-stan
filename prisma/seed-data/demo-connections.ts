type Channel = "Devpost" | "GitHub" | "LinkedIn"

type Connection = {
  name: string
  via: string
  company: string
  source: string
  channels: Channel[]
  before: string[]
}

const CONNECTIONS: Connection[] = [
  {
    name: "Vincent W.",
    via: "CutOS, Hum AI, Nexus AI",
    company: "Shopify",
    source: "https://devpost.com/software/cutos",
    channels: ["Devpost", "LinkedIn"],
    before: ["Fidelity"],
  },
  {
    name: "Jonathan M.",
    via: "CutOS",
    company: "Notion",
    source: "https://devpost.com/software/cutos",
    channels: ["Devpost", "GitHub", "LinkedIn"],
    before: ["Lyft", "Intuit"],
  },
  {
    name: "Julian C.",
    via: "CutOS",
    company: "Shopify",
    source: "https://devpost.com/software/cutos",
    channels: ["Devpost", "GitHub", "LinkedIn"],
    before: ["Nous Research", "RBC"],
  },
  {
    name: "Kaibo H.",
    via: "Hum AI",
    company: "Vercel",
    source: "https://devpost.com/software/hum-ai",
    channels: ["Devpost", "LinkedIn"],
    before: ["Shopify", "RBC"],
  },
  {
    name: "Joshua D.",
    via: "uoft-13 repo",
    company: "Meta",
    source: "https://github.com/VinceKLW/uoft-13",
    channels: ["GitHub", "LinkedIn"],
    before: ["Shopify", "theScore"],
  },
  {
    name: "Jay C.",
    via: "Nexus AI",
    company: "CIBC",
    source: "https://devpost.com/software/nexus-ai-g2eq10",
    channels: ["Devpost", "LinkedIn"],
    before: ["Toronto Hydro"],
  },
  {
    name: "Tommy M.",
    via: "Nexus AI",
    company: "TDM Partners",
    source: "https://devpost.com/software/nexus-ai-g2eq10",
    channels: ["Devpost", "LinkedIn"],
    before: ["Ontario Tech"],
  },
  {
    name: "Kershan A.",
    via: "OTU Webring",
    company: "MDA Space",
    source: "https://github.com/VinceKLW/otu-webring",
    channels: ["GitHub", "LinkedIn"],
    before: ["Ontario Tech"],
  },
  {
    name: "Suchir L.",
    via: "Prepifi",
    company: "Toronto Hydro",
    source: "https://devpost.com/software/prepifi",
    channels: ["Devpost", "LinkedIn"],
    before: [],
  },
  {
    name: "Jun Bin C.",
    via: "OTU Webring",
    company: "H.H. Angus",
    source: "https://github.com/VinceKLW/otu-webring",
    channels: ["GitHub", "LinkedIn"],
    before: ["University of Toronto"],
  },
  {
    name: "Matthew S.",
    via: "OTU Webring",
    company: "Ontario Government",
    source: "https://github.com/VinceKLW/otu-webring",
    channels: ["GitHub", "LinkedIn"],
    before: [],
  },
  {
    name: "Marshal G.",
    via: "uoft-13 repo",
    company: "University of Toronto",
    source: "https://github.com/VinceKLW/uoft-13",
    channels: ["GitHub", "LinkedIn"],
    before: [],
  },
  {
    name: "Sunny P.",
    via: "OTU Webring",
    company: "Ontario Tech",
    source: "https://github.com/VinceKLW/otu-webring",
    channels: ["GitHub"],
    before: [],
  },
  {
    name: "Devin G.",
    via: "Prepifi",
    company: "Not found",
    source: "https://devpost.com/software/prepifi",
    channels: ["Devpost", "LinkedIn"],
    before: [],
  },
  {
    name: "Ali H.",
    via: "OTU Webring",
    company: "Not found",
    source: "https://github.com/VinceKLW/otu-webring",
    channels: ["GitHub"],
    before: [],
  },
]

export { CONNECTIONS }
export type { Channel, Connection }
