import { Color } from 'p5';
import '../../lib';

const salmon = '#ff9661';

const bladeX1: number[] = [];
const bladeY1: number[] = [];
const bladeX2: number[] = [];
const bladeY2: number[] = [];
const bladeWeight: number[] = [];
const bladeColor: number[] = [];

export function setup() {
  createFullScreenCanvas();

  // console.log(width);

  // Grass blades
  for (let i = 0; i < width; i += Math.random() * 5) {
    for (let j = height / 2; j < height + 20; j += Math.random() * 5) {
      const r = 0x1a;
      const g = Math.floor(0x74 + Math.random() * 20);
      const b = Math.floor(0x29);
      bladeX1.push(i);
      bladeY1.push(j);
      bladeX2.push(i + Math.random() * 2);
      bladeY2.push(j - 20 * Math.random() * 5);
      bladeWeight.push(1 + Math.random() * 2);
      bladeColor.push(r, g, b);
    }
  }
}

export function draw() {
  // Sky
  background('#78e3ec');

  // Sun
  fill('#f4f2ed');
  stroke('#e4911c');
  strokeWeight(20);
  circle(width - 50, 50, 100);

  // Grass base
  stroke(0);
  strokeWeight(1);
  fill('#525649');
  rect(0, height / 2, width, height / 2);

  // // Grass blades
  // for (let i = 0; i < bladeX1.length; i++) {
  //   stroke(bladeColor[i * 3], bladeColor[i * 3 + 1], bladeColor[i * 3 + 2]);
  //   strokeWeight(bladeWeight[i]);
  //   line(bladeX1[i], bladeY1[i], bladeX2[i], bladeY2[i]);
  // }

  // Flowehs
  for (let i = 0; i < 5; i++) {
    textSize(75);
    text('🌸', i * 100 + mouseX, height / 2 + 75 / 3);
    text('🐞', i * 100 + 100 + mouseX, height * 0.6);
  }
}
