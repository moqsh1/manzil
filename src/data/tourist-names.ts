type Spot = {
  id: string
  name: string
  en: string
  lat: number
  lng: number
  pop: number
  tier: number
  kind: string
  state: string
}

const HINTS: [string, string, number, number][] = [
  ["Jaipur", "राजस्थान", 26.91, 75.79],
  ["Jodhpur", "राजस्थान", 26.27, 73.01],
  ["Udaipur", "राजस्थान", 24.59, 73.68],
  ["Jaisalmer", "राजस्थान", 26.92, 70.91],
  ["Bikaner", "राजस्थान", 28.02, 73.31],
  ["Ajmer", "राजस्थान", 26.45, 74.64],
  ["Pushkar", "राजस्थान", 26.49, 74.55],
  ["Alwar", "राजस्थान", 27.56, 76.6],
  ["Bharatpur", "राजस्थान", 27.22, 77.49],
  ["Sawai Madhopur", "राजस्थान", 26.02, 76.35],
  ["Chittorgarh", "राजस्थान", 24.89, 74.62],
  ["Kota", "राजस्थान", 25.18, 75.83],
  ["Bundi", "राजस्थान", 25.44, 75.64],
  ["Jhunjhunun", "राजस्थान", 28.13, 75.4],
  ["Sikar", "राजस्थान", 27.61, 75.14],
  ["Nagaur", "राजस्थान", 27.2, 73.73],
  ["Jalor", "राजस्थान", 25.35, 72.62],
  ["Barmer", "राजस्थान", 25.75, 71.39],
  ["Pali", "राजस्थान", 25.77, 73.32],
  ["Nathdwara", "राजस्थान", 24.93, 73.82],
  ["Osian", "राजस्थान", 26.73, 72.91],
  ["Amber", "राजस्थान", 26.98, 75.87],
  ["Kumbhalgarh", "राजस्थान", 25.15, 73.58],
  ["Agra", "उत्तर प्रदेश", 27.18, 78.02],
  ["Varanasi", "उत्तर प्रदेश", 25.32, 83.01],
  ["Lucknow", "उत्तर प्रदेश", 26.84, 80.92],
  ["Mathura", "उत्तर प्रदेश", 27.5, 77.67],
  ["Vrindavan", "उत्तर प्रदेश", 27.58, 77.7],
  ["Ayodhya", "उत्तर प्रदेश", 26.8, 82.2],
  ["Prayagraj", "उत्तर प्रदेश", 25.44, 81.84],
  ["Jhansi", "उत्तर प्रदेश", 25.46, 78.58],
  ["Orchha", "उत्तर प्रदेश", 25.35, 78.64],
  ["Haridwar", "उत्तराखंड", 29.96, 78.16],
  ["Rishikesh", "उत्तराखंड", 30.12, 78.29],
  ["Dehradun", "उत्तराखंड", 30.32, 78.03],
  ["Nainital", "उत्तराखंड", 29.39, 79.45],
  ["Mussoorie", "उत्तराखंड", 30.46, 78.07],
  ["Almora", "उत्तराखंड", 29.6, 79.66],
  ["Joshimath", "उत्तराखंड", 30.56, 79.57],
  ["Ranikhet", "उत्तराखंड", 29.64, 79.43],
  ["Ramnagar", "उत्तराखंड", 29.39, 79.13],
  ["Shimla", "हिमाचल प्रदेश", 31.1, 77.17],
  ["Manali", "हिमाचल प्रदेश", 32.24, 77.19],
  ["Dharamsala", "हिमाचल प्रदेश", 32.22, 76.32],
  ["Dalhousie", "हिमाचल प्रदेश", 32.54, 75.97],
  ["Kullu", "हिमाचल प्रदेश", 31.96, 77.11],
  ["Kasauli", "हिमाचल प्रदेश", 30.9, 76.97],
  ["Manikaran", "हिमाचल प्रदेश", 32.03, 77.35],
  ["Chamba", "हिमाचल प्रदेश", 32.56, 76.13],
  ["Palampur", "हिमाचल प्रदेश", 32.11, 76.54],
  ["Mandi", "हिमाचल प्रदेश", 31.71, 76.93],
  ["Kaza", "भारत", 32.23, 78.07],
  ["Srinagar", "जम्मू और कश्मीर", 34.08, 74.8],
  ["Jammu", "जम्मू और कश्मीर", 32.73, 74.87],
  ["Pahalgam", "जम्मू और कश्मीर", 34.02, 75.32],
  ["Katra", "जम्मू और कश्मीर", 32.99, 74.95],
  ["Yusmarg", "जम्मू और कश्मीर", 33.84, 74.67],
  ["Bhaderwah", "जम्मू और कश्मीर", 32.98, 75.71],
  ["Leh", "लद्दाख", 34.16, 77.58],
  ["Kargil", "लद्दाख", 34.56, 76.13],
  ["Delhi", "दिल्ली", 28.65, 77.23],
  ["New Delhi", "दिल्ली", 28.61, 77.21],
  ["Amritsar", "पंजाब", 31.63, 74.87],
  ["Chandigarh", "चंडीगढ़", 30.74, 76.78],
  ["Ahmedabad", "गुजरात", 23.03, 72.59],
  ["Bhuj", "गुजरात", 23.25, 69.67],
  ["Dwarka", "गुजरात", 22.24, 68.97],
  ["Junagadh", "गुजरात", 21.52, 70.46],
  ["Porbandar", "गुजरात", 21.64, 69.61],
  ["Palitana", "गुजरात", 21.52, 71.83],
  ["Mandvi", "गुजरात", 22.83, 69.35],
  ["Vadodara", "गुजरात", 22.3, 73.2],
  ["Lothal", "गुजरात", 22.52, 72.25],
  ["Diu", "दादरा और नगर हवेली और दमन और दीव", 20.71, 70.98],
  ["Daman", "दादरा और नगर हवेली और दमन और दीव", 20.4, 72.83],
  ["Silvassa", "दादरा और नगर हवेली और दमन और दीव", 20.27, 73.01],
  ["Mumbai", "महाराष्ट्र", 19.08, 72.88],
  ["Pune", "महाराष्ट्र", 18.52, 73.86],
  ["Nashik", "महाराष्ट्र", 19.99, 73.79],
  ["Aurangabad", "महाराष्ट्र", 19.88, 75.34],
  ["Kolhapur", "महाराष्ट्र", 16.7, 74.24],
  ["Shirdi", "महाराष्ट्र", 19.77, 74.48],
  ["Lonavala", "महाराष्ट्र", 18.75, 73.41],
  ["Mahabaleshwar", "महाराष्ट्र", 17.93, 73.66],
  ["Matheran", "महाराष्ट्र", 18.99, 73.27],
  ["Alibag", "महाराष्ट्र", 18.64, 72.87],
  ["Malvan", "महाराष्ट्र", 16.06, 73.46],
  ["Lonar", "महाराष्ट्र", 19.98, 76.51],
  ["Daulatabad", "महाराष्ट्र", 19.94, 75.21],
  ["Amboli", "महाराष्ट्र", 15.96, 74],
  ["Saputara", "महाराष्ट्र", 20.58, 73.75],
  ["Panjim", "गोवा", 15.5, 73.83],
  ["Margao", "गोवा", 15.27, 73.96],
  ["Mapusa", "गोवा", 15.59, 73.81],
  ["Bengaluru", "कर्नाटक", 12.97, 77.59],
  ["Mysuru", "कर्नाटक", 12.31, 76.66],
  ["Madikeri", "कर्नाटक", 12.42, 75.74],
  ["Chikmagalur", "कर्नाटक", 13.32, 75.77],
  ["Gokarna", "कर्नाटक", 14.55, 74.32],
  ["Udupi", "कर्नाटक", 13.34, 74.75],
  ["Hampi", "कर्नाटक", 15.34, 76.46],
  ["Mangaluru", "कर्नाटक", 12.91, 74.86],
  ["Hassan", "कर्नाटक", 13.01, 76.1],
  ["Dandeli", "कर्नाटक", 15.25, 74.63],
  ["Sakleshpur", "कर्नाटक", 12.94, 75.78],
  ["Belur", "कर्नाटक", 13.16, 75.86],
  ["Shravanabelagola", "कर्नाटक", 12.86, 76.49],
  ["Kochi", "केरल", 9.93, 76.26],
  ["Thiruvananthapuram", "केरल", 8.52, 76.94],
  ["Alappuzha", "केरल", 9.5, 76.34],
  ["Munnar", "केरल", 10.09, 77.06],
  ["Varkala", "केरल", 8.74, 76.72],
  ["Kozhikode", "केरल", 11.25, 75.78],
  ["Kannur", "केरल", 11.87, 75.37],
  ["Guruvayur", "केरल", 10.59, 76.04],
  ["Bekal", "केरल", 12.39, 75.03],
  ["Chennai", "तमिलनाडु", 13.08, 80.27],
  ["Madurai", "तमिलनाडु", 9.93, 78.12],
  ["Ooty", "तमिलनाडु", 11.41, 76.7],
  ["Kodaikanal", "तमिलनाडु", 10.24, 77.49],
  ["Coonoor", "तमिलनाडु", 11.35, 76.8],
  ["Mamallapuram", "तमिलनाडु", 12.62, 80.19],
  ["Kanniyakumari", "तमिलनाडु", 8.08, 77.55],
  ["Rameswaram", "तमिलनाडु", 9.29, 79.32],
  ["Thanjavur", "तमिलनाडु", 10.79, 79.14],
  ["Kanchipuram", "तमिलनाडु", 12.83, 79.7],
  ["Tiruchirappalli", "तमिलनाडु", 10.79, 78.7],
  ["Yercaud", "तमिलनाडु", 11.78, 78.21],
  ["Karaikudi", "तमिलनाडु", 10.07, 78.78],
  ["Kumbakonam", "तमिलनाडु", 10.96, 79.38],
  ["Chidambaram", "तमिलनाडु", 11.4, 79.69],
  ["Tiruvannamalai", "तमिलनाडु", 12.23, 79.07],
  ["Palani", "तमिलनाडु", 10.45, 77.52],
  ["Puducherry", "पुदुच्चेरी", 11.94, 79.83],
  ["Hyderabad", "तेलंगाना", 17.39, 78.49],
  ["Warangal", "तेलंगाना", 18, 79.58],
  ["Visakhapatnam", "आंध्र प्रदेश", 17.69, 83.22],
  ["Tirupati", "आंध्र प्रदेश", 13.63, 79.42],
  ["Vijayawada", "आंध्र प्रदेश", 16.51, 80.63],
  ["Srisailam", "आंध्र प्रदेश", 16.07, 78.87],
  ["Bhubaneswar", "ओडिशा", 20.27, 85.84],
  ["Puri", "ओडिशा", 19.81, 85.83],
  ["Konark", "ओडिशा", 19.89, 86.09],
  ["Cuttack", "ओडिशा", 20.46, 85.88],
  ["Kolkata", "पश्चिम बंगाल", 22.57, 88.36],
  ["Darjeeling", "पश्चिम बंगाल", 27.04, 88.26],
  ["Kalimpong", "पश्चिम बंगाल", 27.06, 88.47],
  ["Siliguri", "पश्चिम बंगाल", 26.73, 88.43],
  ["Bolpur", "पश्चिम बंगाल", 23.66, 87.7],
  ["Murshidabad", "पश्चिम बंगाल", 24.18, 88.27],
  ["Bishnupur", "पश्चिम बंगाल", 23.07, 87.32],
  ["Gangtok", "सिक्किम", 27.33, 88.61],
  ["Patna", "बिहार", 25.61, 85.14],
  ["Gaya", "बिहार", 24.8, 85],
  ["Bodh Gaya", "बिहार", 24.7, 84.99],
  ["Rajgir", "बिहार", 25.03, 85.42],
  ["Ranchi", "झारखंड", 23.34, 85.31],
  ["Deoghar", "झारखंड", 24.49, 86.7],
  ["Bhopal", "मध्य प्रदेश", 23.26, 77.41],
  ["Indore", "मध्य प्रदेश", 22.72, 75.86],
  ["Gwalior", "मध्य प्रदेश", 26.22, 78.18],
  ["Jabalpur", "मध्य प्रदेश", 23.17, 79.95],
  ["Ujjain", "मध्य प्रदेश", 23.18, 75.77],
  ["Pachmarhi", "मध्य प्रदेश", 22.47, 78.43],
  ["Mandu", "मध्य प्रदेश", 22.34, 75.39],
  ["Maheshwar", "मध्य प्रदेश", 22.18, 75.59],
  ["Bhedaghat", "मध्य प्रदेश", 23.13, 79.8],
  ["Chanderi", "मध्य प्रदेश", 24.71, 78.14],
  ["Maihar", "मध्य प्रदेश", 24.27, 80.76],
  ["Sanchi", "मध्य प्रदेश", 23.48, 77.74],
  ["Amarkantak", "छत्तीसगढ़", 22.67, 81.75],
  ["Raipur", "छत्तीसगढ़", 21.25, 81.63],
  ["Jagdalpur", "छत्तीसगढ़", 19.07, 82.03],
  ["Guwahati", "असम", 26.14, 91.74],
  ["Shillong", "मेघालय", 25.58, 91.89],
  ["Cherrapunji", "मेघालय", 25.3, 91.7],
  ["Imphal", "मणिपुर", 24.81, 93.94],
  ["Aizawl", "मिज़ोरम", 23.73, 92.72],
  ["Kohima", "नागालैंड", 25.67, 94.11],
  ["Agartala", "त्रिपुरा", 23.83, 91.28],
  ["Itanagar", "अरुणाचल प्रदेश", 27.08, 93.61],
  ["Ziro", "अरुणाचल प्रदेश", 27.63, 93.83],
  ["Tawang", "अरुणाचल प्रदेश", 27.59, 91.86],
  ["Port Blair", "अंडमान और निकोबार", 11.67, 92.75],
  ["Kavaratti", "लक्षद्वीप", 10.56, 72.64],
]

function fold(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, "")
}

function apart(aLat: number, aLng: number, bLat: number, bLng: number) {
  const dlat = (aLat - bLat) * 111
  const dlng = (aLng - bLng) * 111 * Math.cos((aLat * Math.PI) / 180)
  return Math.hypot(dlat, dlng)
}

function rank(place: Spot) {
  const kind = place.kind === "राजधानी" ? 0 : place.kind === "शहर" ? 1 : place.kind === "कस्बा" ? 2 : place.kind === "धार्मिक" ? 3 : place.kind === "पर्यटन" ? 4 : place.kind === "गाँव" ? 5 : 6
  return kind * 1e7 - place.pop
}

export function extraTouristIds(places: Spot[]) {
  const buckets = new Map<string, Spot[]>()
  for (const place of places) {
    for (const key of [fold(place.en), fold(place.name)]) {
      if (key.length < 3) continue
      const list = buckets.get(key)
      if (list) list.push(place)
      else buckets.set(key, [place])
    }
  }
  const picked: Spot[] = []
  const seen = new Set<string>()
  const take = (place: Spot | null) => {
    if (!place || seen.has(place.id)) return
    seen.add(place.id)
    picked.push(place)
  }
  for (const [en, state, lat, lng] of HINTS) {
    const key = fold(en)
    let best: Spot | null = null
    let bestKm = Infinity
    for (const place of buckets.get(key) ?? []) {
      if (place.state !== state) continue
      const km = apart(place.lat, place.lng, lat, lng)
      if (km > 45) continue
      if (!best || km < bestKm - 12 || (km <= bestKm + 12 && rank(place) < rank(best))) {
        best = place
        bestKm = km
      }
    }
    take(best)
  }
  for (const place of places) {
    if (place.kind === "धार्मिक" && place.tier === 1) take(place)
  }
  const kept: Spot[] = []
  const ordered = picked.slice().sort((a, b) => rank(a) - rank(b))
  for (const place of ordered) {
    const name = fold(place.name)
    const english = fold(place.en)
    const twin = kept.some((other) => {
      if (apart(place.lat, place.lng, other.lat, other.lng) > 12) return false
      return (name.length > 2 && name === fold(other.name)) || (english.length > 2 && english === fold(other.en))
    })
    if (!twin) kept.push(place)
  }
  return new Set(kept.map((place) => place.id))
}
