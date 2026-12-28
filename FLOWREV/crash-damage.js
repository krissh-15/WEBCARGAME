// Cars remain intact after collisions.
export function makeDamage(){
 return {
  settle(){},repair(){},impact(){},update(){},
  handling(){return {n:0,bias:0,steer:1}},
  traction(){return 1}
 }
}
