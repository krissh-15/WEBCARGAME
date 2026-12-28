export const garageSpecs=[
  {name:'bmw-m3-e46-gtr',label:'BMW M3 E46 GTR',drivetrain:'sport'}
]

export async function loadGarageVehicle(scene,envMap,spec){
  if(spec.name!=='bmw-m3-e46-gtr')throw Error('Unknown garage vehicle')
  const {loadBMW}=await import('./bmw-m3.js')
  return loadBMW(scene,envMap)
}
