/* Articulated toys and scenery in local model space. Models face +Z and
 * pivot about their centre. The phase is driven by distance, not frame count. */
Kit.toys = (D) => {
  const { box, cube, ball, cyl, cone, ring, jewel, glow, group, shadow, rod } = D;
  const football = Kit.footballModel && D.model(Kit.footballModel);
  const white = '#fff9f4',
    navy = '#25193f',
    pink = '#ff2877',
    red = '#f83249',
    yellow = '#ffbe08',
    orange = '#ff7020',
    blue = '#1374fa',
    mint = '#3be465',
    aqua = '#18dff9',
    wood = '#b36233',
    choc = '#753421';
  const sides = [-1, 1],
    PI = Math.PI;
  function eyes(y, z, width = 0.38, size = 0.1, col = navy) {
    for (const i of sides) {
      const x = (i * width) / 2;
      ball(x, y, z, size, size * 1.4, size * 0.57, col);
      ball(x - 0.013, y + size * 0.28, z + size * 0.24, size * 0.36, size * 0.36, size * 0.24, white);
      if (col === navy) ball(x * 1.42, y - 0.085, z - 0.022, size * 1.24, size * 0.58, 0.046, '#ff698a');
    }
  }
  function face(y, z, w = 0.38) {
    eyes(y, z, w);
    ball(0, y - 0.081, z + 0.017, 0.153, 0.127, 0.052, navy);
    ball(0, y - 0.109, z + 0.045, 0.09, 0.053, 0.017, '#ff5890');
  }
  function wheels(x, y, z, r) {
    for (const i of sides) {
      cyl(i * x, y, z, r, r * 0.5, r, navy, 0, PI / 2);
      cyl(i * (x + r * 0.25), y, z, r * 0.57, 0.04, r * 0.57, '#b4cdf0', 0, PI / 2);
      cyl(i * (x + r * 0.27), y, z, r * 0.26, 0.05, r * 0.26, yellow, 0, PI / 2);
    }
  }
  function toy(id, x, y, z, size = 1, yaw = 0, phase = 0, tint, roll = 0, pitch = 0) {
    group(x, y, z, size, yaw, roll, pitch, () => {
      const walk = Math.sin(phase),
        bounce = Math.abs(walk);
      switch (id) {
        case 'cross':
          for (const i of sides) cube(0, 0, 0, 0.24, 0.23, 1.06, tint || blue, (i * PI) / 4);
          break;
        case 'nought':
          ring(0, 0, 0, 1, 1, 1, tint || red, 0, 0, PI / 2);
          break;
        case 'two':
        case 'block':
        case 'marsh':
        case 'beat':
        case 'egg': {
          const body = tint || { beat: '#ff3268', block: '#81dd23', two: yellow }[id] || white;
          const round = id === 'egg';
          for (const i of sides) {
            ball(i * 0.21, -0.354 + bounce * 0.035, i * walk * 0.24, 0.245, 0.213, 0.321, orange);
            ball(i * 0.444, -0.028 + i * walk * 0.09, -i * walk * 0.17, 0.19, 0.19, 0.19, white);
          }
          if (round) ball(0, 0, 0, 0.7, 0.94, 0.7, body);
          else cube(0, 0.061, 0, 0.752, 0.698, 0.69, body);
          face(0.132, round ? 0.31 : 0.35, 0.325);
          if (id === 'beat') {
            ring(0, 0.15, 0, 0.92, 0.82, 0.44, navy);
            for (const i of sides) cube(0.39 * i, 0.109, 0, 0.15, 0.34, 0.32, aqua);
          } else {
            cube(0, -0.14, 0, 0.79, 0.146, 0.751, id === 'block' ? blue : pink);
            cube(0.16, -0.23 + walk * 0.04, -0.57, 0.172, 0.086, 0.58, pink, -0.25, 0, -0.3 + walk * 0.12);
          }
          if (round) {
            ball(0, -0.41, 0, 0.95, 0.16, 1.03, '#adc9ea');
            cube(0, -0.42, -0.64, 0.24, 0.11, 0.58, blue);
          }
          break;
        }
        case 'runner':
        case 'striker':
        case 'keeper':
        case 'paint':
        case 'chick': {
          const shirt = tint || (id === 'paint' ? pink : id === 'keeper' ? red : blue);
          for (const i of sides) {
            if (id === 'keeper') {
              rod(i * 0.17, 0, 0, i * 0.4, 0.036, 0, 0.112, shirt);
              cyl(i * 0.366, 0.03, 0, 0.19, 0.065, 0.19, yellow, 0, 1.57);
            }
            cube(i * 0.117, -0.379 + Math.max(0, i * walk) * 0.12, i * walk * 0.18, 0.19, 0.173, 0.27, white);
            ball(
              i * (id === 'keeper' ? 0.399 : 0.256),
              id === 'keeper' ? 0.03 : -0.083,
              -i * walk * 0.144,
              0.168,
              0.18,
              0.17,
              id === 'keeper' ? white : '#ffc38a'
            );
          }
          cube(0, -0.106, 0, 0.407, 0.395, 0.32, shirt);
          ball(0, 0.203, 0, 0.633, 0.59, 0.55, id === 'chick' ? yellow : '#ffbe83');
          if (id === 'runner') ball(0, 0.248, -0.114, 0.635, 0.352, 0.41, choc);
          else cube(0, 0.3, -0.105, 0.599, 0.442, 0.42, choc);
          eyes(0.194, 0.257, 0.237, 0.073);
          if (id === 'chick') ball(0, 0.112, 0.276, 0.221, 0.119, 0.154, orange);
          else {
            ball(0, 0.397, 0, 0.68, 0.296, 0.647, shirt);
            cube(0, 0.344, 0.263, 0.62, 0.064, 0.376, shirt);
            if (id === 'runner') {
              ball(0, 0.55, 0, 0.105, 0.085, 0.105, yellow);
              cube(0, 0.354, -0.302, 0.211, 0.067, 0.051, yellow);
            }
          }
          if (id === 'paint') {
            cube(0.26, -0.04, 0.29, 0.24, 0.239, 0.578, yellow);
            cyl(0.26, -0.04, 0.56, 0.172, 0.101, 0.172, aqua, 0, 0, PI / 2);
          }
          break;
        }
        case 'frog':
        case 'crab':
        case 'blob':
        case 'duck':
        case 'fish':
        case 'bee':
        case 'monster':
        case 'snake': {
          const body =
            tint ||
            {
              frog: '#7cd922',
              crab: red,
              blob: '#fb5aaf',
              duck: yellow,
              fish: orange,
              bee: yellow,
              monster: '#97ed18',
              snake: mint
            }[id];
          ball(0, 0, 0, 0.91, 0.727, 0.8, body);
          if (id === 'crab' || id === 'frog') {
            for (const i of sides) {
              ball(0.218 * i, 0.272, 0.17, 0.31, 0.31, 0.28, body);
              ball(0.218 * i, 0.293, 0.244, 0.25, 0.25, 0.22, white);
              for (let j = -1; j <= 1; j++)
                ball(i * 0.38, -0.21, j * 0.19, 0.36, 0.13, 0.135, body, 0, i * (walk * 0.15 - 0.24));
              if (id === 'crab') {
                ball(i * 0.613, 0.137, 0, 0.399, 0.415, 0.29, red);
                cone(i * 0.664, 0.3, 0, 0.2, 0.36, 0.21, red, 0, i * 0.36);
                rod(i * 0.3, -0.1, 0, i * 0.61, 0.1, 0, 0.11, red);
              }
            }
            eyes(0.292, 0.347, 0.44, 0.12);
            ball(0, -0.034, 0.392, 0.424, 0.309, 0.097, navy);
            ball(0, -0.105, 0.435, 0.28, 0.135, 0.05, '#ff7b88');
          } else {
            face(0.056, 0.373, 0.348);
            if (id === 'duck') ball(0, -0.043, 0.432, 0.39, 0.14, 0.27, orange);
            if (id === 'bee') cyl(0, 0, -0.02, 0.92, 0.18, 0.74, navy, 0, 0, PI / 2);
            if (id === 'bee' || id === 'fish')
              for (const i of sides)
                ball(
                  0.436 * i,
                  0.1,
                  -0.13,
                  0.464,
                  0.186,
                  0.31,
                  id === 'bee' ? white : yellow,
                  0,
                  i * (0.9 + 0.43 * walk)
                );
            if (id === 'fish')
              for (const i of sides) ball(0, i * 0.152, -0.482, 0.142, 0.38, 0.285, yellow, 0, 0, -i * 0.55);
            if (id === 'monster')
              for (const i of sides) cone(0.241 * i, 0.29, 0, 0.17, 0.39, 0.174, white, 0, -i * 0.46);
            if (id === 'snake') cube(0, -0.096, 0.462, 0.075, 0.04, 0.28, red);
          }
          break;
        }
        case 'cat':
        case 'chef':
        case 'troll':
        case 'bunny':
        case 'bear':
        case 'dino': {
          const skin =
            tint ||
            { cat: '#ff9631', chef: '#ad5933', troll: '#9962f4', bunny: white, bear: '#c77541', dino: '#62db36' }[
              id
            ];
          ball(0, -0.17, 0, 0.54, 0.559, 0.46, skin);
          ball(0, -0.201, 0.127, 0.408, 0.425, 0.267, '#fff0c0');
          ball(0, 0.145, 0, 0.802, 0.669, 0.698, skin);
          for (const i of sides) {
            ball(i * 0.197, -0.392, walk * 0.136 * i, 0.245, 0.181, 0.26, skin);
            ball(i * 0.304, -0.142, -walk * 0.123 * i, 0.162, 0.3, 0.158, skin, 0, i * (0.494 + walk * 0.231));
            if (id === 'dino') continue;
            if (id === 'cat' || id === 'troll')
              cone(0.238 * i, 0.433, 0, 0.258, 0.331, 0.282, id === 'troll' ? yellow : skin, 0, -i * 0.4);
            else {
              ball(0.245 * i, 0.397, -0.05, 0.23, id === 'bunny' ? 0.637 : 0.224, 0.178, skin, 0, -i * 0.21);
              ball(0.245 * i, 0.405, 0.002, 0.141, id === 'bunny' ? 0.49 : 0.131, 0.108, '#ff9589', 0, -i * 0.21);
            }
          }
          if (id === 'chef') {
            cyl(0, 0.447, 0, 0.56, 0.207, 0.55, white);
            for (let i = -1; i <= 1; i++) ball(i * 0.187, 0.586, 0, 0.32, 0.32, 0.326, white);
          }
          if (id === 'dino') {
            cube(0, 0.01, 0.293, 0.62, 0.3, 0.48, '#9be843');
            for (const i of sides) ball(i * 0.123, 0.08, 0.525, 0.059, 0.057, 0.04, navy);
            for (let i = 0; i < 4; i++) cone(0, 0.481 - 0.116 * i, -0.133 - i * 0.073, 0.18, 0.197, 0.177, orange);
            cone(0, -0.175, -0.321, 0.276, 0.63, 0.287, skin, 0, 0, -PI / 2);
            eyes(0.217, 0.316, 0.332);
          } else face(0.159, 0.336, 0.323);
          break;
        }
        case 'magnet':
        case 'drill':
        case 'bot': {
          const skin = tint || (id === 'bot' ? '#704fc9' : id === 'drill' ? yellow : aqua);
          cube(0, 0.128, 0, 0.789, 0.594, 0.595, skin);
          cube(0, 0.127, 0.216, 0.699, 0.443, 0.29, navy);
          eyes(0.126, 0.366, 0.312, 0.089, id === 'bot' ? '#ff3458' : aqua);
          cube(0, -0.227, 0, 0.467, 0.272, 0.357, skin);
          for (const i of sides) {
            ball(0.391 * i, -0.169, -i * walk * 0.125, 0.216, 0.225, 0.227, skin);
            cube(0.147 * i, -0.394, i * walk * 0.159, 0.234, 0.169, 0.278, navy);
          }
          if (id === 'drill') cone(0.341, -0.154, 0.268, 0.229, 0.454, 0.235, '#8caed7', 0, 0, PI / 2);
          if (id === 'magnet') {
            ring(0.449, -0.045, 0.174, 0.43, 0.46, 0.67, red);
            for (const i of sides) cube(0.449 + 0.16 * i, 0.135, 0.177, 0.12, 0.165, 0.144, white);
          }
          ball(0, 0.479, 0, 0.132, 0.141, 0.139, yellow);
          break;
        }
        case 'kart':
        case 'truck':
        case 'tank': {
          const color = tint || (id === 'tank' ? orange : red);
          const r = id === 'truck' ? 0.46 : 0.326;
          for (const i of sides) wheels(0.384, -0.188, 0.347 * i, r);
          cube(0, -0.088, 0, 0.827, 0.276, 1.172, color);
          cube(0, -0.175, 0.581, 0.862, 0.137, 0.097, navy);
          for (const i of sides) {
            ball(0.263 * i, -0.041, 0.562, 0.159, 0.127, 0.116, yellow);
            cyl(0.236 * i, -0.137, -0.608, 0.162, 0.132, 0.168, navy, 0, 0, PI / 2);
          }
          if (id === 'tank') {
            cube(0, 0.135, 0, 0.605, 0.308, 0.571, color);
            cyl(0, 0.174, 0.458, 0.193, 0.721, 0.193, aqua, 0, 0, PI / 2);
            ring(0, 0.174, 0.819, 0.274, 0.274, 0.421, pink);
          } else if (id === 'kart') {
            cube(0, 0.112, -0.059, 0.48, 0.18, 0.423, navy);
            const driver = { '#ffb512': 'bear', '#00aef7': 'cat', '#be5cf2': 'bunny' }[color] || 'marsh';
            toy(driver, 0, 0.296, -0.099, 0.51, 0, phase);
            for (const i of sides) {
              cyl(0.337 * i, -0.016, -0.611, 0.14, 0.06, 0.14, yellow, 0, 0, PI / 2);
              cyl(0.236 * i, -0.137, -0.68, 0.098, 0.04, 0.098, orange, 0, 0, PI / 2);
            }
            box(0, 0.14, -0.54, 0.96, 0.08, 0.204, color);
          } else {
            cube(0, 0.229, -0.037, 0.638, 0.461, 0.558, color);
            cube(0, 0.241, 0.065, 0.659, 0.28, 0.398, '#274688');
          }
          break;
        }
        case 'plane':
        case 'rocket':
          cone(0, 0, 0, 0.335, 1.25, 0.338, id === 'plane' ? white : pink, 0, 0, PI / 2);
          for (const i of sides)
            (id === 'plane' && size < 1 ? box : cube)(
              0.25 * i, 0, -0.095, 0.39, 0.056, 0.99, id === 'plane' ? white : blue, -i * 0.49, i * 0.201
            );
          cyl(0, 0, -0.542, 0.246, 0.227, 0.232, blue, 0, 0, PI / 2);
          break;
        case 'crate':
          cube(0, 0, 0, 0.965, 0.965, 0.965, wood);
          for (const i of sides) {
            box(i * 0.409, 0, 0, 0.134, 1, 1, '#ffc16e');
            box(0, 0.409 * i, 0, 0.84, 0.13, 1, '#ffac50');
            box(0, 0, 0, 0.127, 1.068, 1, '#ffcf75', 0, i * 0.78);
          }
          break;
        case 'cloud':
          D.cloud(0, 0, 0, 1, 1, 1, white);
          break;
        case 'football':
          football();
          break;
        case 'golf':
        case 'marble':
        case 'ball':
        case 'water': {
          const col = tint || (id === 'water' || id === 'marble' ? aqua : white);
          ball(0, 0, 0, 1, 1, 1, col);
          if (id === 'ball' || id === 'marble')
            for (let i = 0; i < 3; i++)
              cyl(0, 0, 0, 1.014, 0.235, 1.014, [pink, blue, yellow][i], 0, 0, (i * PI) / 3);
          if (id === 'water') cone(0, 0.46, 0, 0.164, 0.204, 0.188, blue);
          break;
        }
        case 'star':
          ball(0, 0, 0, 0.614, 0.61, 0.23, yellow);
          for (let j = 0; j < 5; j++) {
            const a = j * PI * 0.4;
            cone(0.32 * Math.sin(a), 0.32 * Math.cos(a), 0, 0.422, 0.46, 0.2, yellow, 0, -a);
          }
          face(0.027, 0.122, 0.265);
          break;
        case 'coin':
        case 'cup':
          cyl(0, 0, 0, 0.935, 0.17, 0.935, orange, 0, 0, PI / 2);
          for (const i of sides)
            cyl(0, 0, 0.083 * i, 0.816, 0.047, 0.816, yellow, 0, 0, PI / 2);
          D.star(0, 0, 0, 1, 1, 1, '#fff675');
          break;
        case 'gem':
          jewel(0, 0, 0, 1, 1.28, 1, tint || aqua);
          break;
        case 'cannon':
        case 'bucket':
          cyl(0, -0.043, 0, 0.868, 0.692, 0.868, blue);
          ring(0, 0.31, 0, 1, 1, 0.8, yellow, 0, 0, PI / 2);
          cyl(0, 0.31, 0, 0.76, 0.02, 0.76, navy);
          if (id === 'bucket') face(-0.036, 0.421);
          break;
        case 'berry':
          // A purple grape cluster with a little stem.
          for (let row = 0; row < 3; row++)
            for (let j = -1; j <= 1; j++) {
              const a = (j * PI * 2) / 3 + row;
              ball(
                Math.sin(a) * (0.23 - row * 0.083),
                0.22 - row * 0.259,
                Math.cos(a) * (0.23 - row * 0.083),
                0.385,
                0.381,
                0.385,
                row === 1 ? '#8025dd' : '#a13aff'
              );
            }
          ball(0.09, 0.45, 0, 0.192, 0.419, 0.196, mint, 0, -1.08);
          break;
        case 'apple':
        case 'carrot':
        case 'candy':
        case 'bulb': {
          if (id === 'carrot') cone(0, -0.067, 0, 0.52, 0.884, 0.514, orange, 0, PI);
          else ball(0, 0, 0, 0.778, 0.81, 0.757, id === 'candy' ? pink : id === 'bulb' ? yellow : red);
          for (const i of sides)
            if (id === 'candy') cone(i * 0.39, 0, 0, 0.393, 0.32, 0.376, red, 0, (i * PI) / 2);
            else ball(i * 0.09, 0.404, 0, 0.141, 0.413, 0.151, mint, 0, -i * 0.573);
          if (id === 'carrot') face(0.132, 0.207, 0.221);
          break;
        }
        case 'pizza':
          group(0, 0, 0, 1, 0, 0, 0.65, () => {
            cyl(0, 0, 0, 0.987, 0.187, 0.987, orange);
            cyl(0, 0.075, 0, 0.884, 0.101, 0.884, '#ffe36b');
            for (let j = 0; j < 6; j++) {
              const a = (j * PI) / 3;
              cyl(Math.sin(a) * 0.29, 0.13, Math.cos(a) * 0.29, 0.193, 0.049, 0.193, red);
            }
            cyl(0, 0.13, 0, 0.183, 0.05, 0.183, red);
          });
          break;
        case 'muffin':
          cone(0, -0.123, 0, 0.694, 0.57, 0.694, '#e3437d', 0, PI);
          ball(0, 0.066, 0, 0.781, 0.412, 0.781, '#ffa4e5');
          ball(0, 0.246, 0, 0.578, 0.318, 0.578, '#fff6fa');
          ball(0, 0.42, 0, 0.243, 0.238, 0.243, red);
          break;
        case 'burger':
        case 'sandwich':
        case 'pancakes':
        case 'cake':
        case 'cheese': {
          const cake = id === 'cake';
          const layers = cake
            ? [pink, white, pink, white, '#ffc7e5']
            : id === 'pancakes'
              ? ['#cc6527', orange, '#cc6527', orange, '#f6a839']
              : ['#ffb342', choc, yellow, mint, '#ffab39'];
          if (id === 'cheese') {
            cube(0, 0, 0, 0.847, 0.491, 0.817, yellow);
            break;
          }
          layers.forEach((col, i) => cyl(0, i * 0.117 - 0.216, 0, 0.861, 0.131, 0.861, col));
          if (cake) toy('apple', 0, 0.365, 0, 0.312);
          else if (id === 'pancakes') cube(0, 0.32, 0, 0.286, 0.091, 0.277, '#fff164', 0.57);
          else ball(0, 0.245, 0, 0.87, 0.279, 0.857, '#ffb451');
          if (id === 'sandwich') face(0.044, 0.43);
          break;
        }
        case 'milk':
          cube(0, 0, 0, 0.66, 0.89, 0.543, white);
          cube(0, 0.065, 0, 0.677, 0.426, 0.55, aqua);
          break;
        case 'hammer':
          cyl(0, -0.111, 0, 0.141, 0.866, 0.141, wood);
          cyl(0, 0.29, 0, 0.396, 0.92, 0.396, red, 0, PI / 2);
          break;
        case 'target':
          for (let i = 0; i < 5; i++)
            cyl(0, 0, i * 0.03, 1 - i * 0.193, 0.081, 1 - i * 0.193, i % 2 ? white : red, 0, 0, PI / 2);
          break;
        default:
          throw new Error('Unknown toy: ' + id);
      }
    });
  }
  function tree(x, y, z, s = 1) {
    cyl(x, y + 0.55 * s, z, 0.208 * s, s, 0.208 * s, wood);
    cone(x, y + 1.25 * s, z, 1.177 * s, 1.571 * s, 1.177 * s, '#21bb6e');
    cone(x, y + 1.81 * s, z, 0.878 * s, 1.148 * s, 0.878 * s, '#72dd31');
  }
  function island(x, y, z, s) {
    cone(x, y - 1.7 * s, z, 5.1 * s, 3.3 * s, 5 * s, '#987698', 0, PI);
    cyl(x, y - 0.23 * s, z, 5.33 * s, 0.63 * s, 5.33 * s, '#84df2c');
    for (let i = -1; i <= 1; i++) tree(x + i * s, y, z, s * (1.12 - 0.38 * Math.abs(i)));
  }
  function books(x, y, z, s) {
    const cover = z < -12 ? box : cube;
    for (let j = 0; j < 3; j++)
      group(x, y + s * (0.24 + 0.5 * j), z, s, j * 0.21, 0, 0, () => {
        cover(0, 0, 0, 3, 0.485, 2.2, [pink, blue, mint][j]);
        box(0, 0, 0.11, 2.87, 0.31, 2.06, '#fff8d6');
      });
  }
  function pencil(x, y, z, h, col) {
    D.shaft(x, y + h / 2, z, 0.33, h, 0.33, col);
    D.point(x, y + h + 0.28, z, 0.33, 0.56, 0.33, '#ffcc8a');
    D.point(x, y + h + 0.52, z, 0.106, 0.28, 0.106, col);
  }
  function setting(bg, t) {
    const dark = bg === 'space' || bg === 'neon';
    const desk = bg === 'school' || bg === 'kitchen';
    if (desk) {
      box(0, 2, -15, 55, 19, 0.7, bg === 'school' ? '#76bde1' : '#ffb28f');
      for (let i = -2; i <= 2; i++) {
        const x = i * 8;
        box(x, 5, -14.4, 7.2, 7, 0.68, white);
        box(x, 5, -14, 6.48, 6.42, 0.5, '#6cd4ff');
        box(x, 5, -13.67, 0.23, 6.6, 0.25, white);
        box(x, 5, -13.67, 6.6, 0.23, 0.25, white);
      }
      for (const i of sides) {
        if (bg === 'school') {
          books(9 * i, 0, -6, 1.6);
          cyl(5.9 * i, 1.06, -7, 1.93, 2.12, 1.93, yellow);
          for (let j = 0; j < 4; j++)
            pencil(5.9 * i - 0.6 + j * 0.39, 1, -7, 2.73 + Math.sin(j * 4) * 0.65, [red, blue, mint, pink][j]);
        } else {
          for (let j = 0; j < 4; j++) {
            const x = (4 + j * 1.88) * i,
              h = 2 + 0.6 * Math.sin(j * 3.6);
            cyl(x, h / 2, -7, 1.8, h, 1.8, white);
            cyl(x, h, -7, 1.87, 0.41, 1.87, [pink, blue, yellow, mint][j]);
            toy(j % 2 ? 'apple' : 'berry', x, h * 0.5, -6.07, 0.92);
          }
        }
      }
    } else {
      for (let i = 0; i < 19; i++) {
        const x = (i % 2 ? -1 : 1) * (7 + ((i * 8) % 23)),
          y = bg === 'track' ? 5 + ((i * 13) % 8) : ((i * 13) % 17) - 5,
          z = -10 - i * 2.61;
        if (dark) jewel(x, y, z, 0.21, 0.45, 0.21, i % 2 ? yellow : white);
        else {
          ball(x + Math.sin(t * 0.22 + i), y, z, 7, 2.23, 3, white);
          ball(x + 0.48 + Math.sin(t * 0.22 + i), y + 0.78, z, 4, 2.88, 3.16, white);
        }
      }
      // Races put their stands along the course, leaving the finish line open.
      if (bg === 'track') return;
      if (bg === 'clouds' || bg === 'space') {
        for (const i of sides)
          for (let j = 0; j < 5; j++) {
            const x = (9.7 + 3.3 * j) * i,
              z = -3 - j * 7;
            if (dark) {
              ball(x, 2 - j, z, 4, 4, 4, j % 2 ? pink : blue);
              ring(x, 2 - j, z, 7, 7, 0.64, yellow, 0, 0.25, 1.34);
            } else island(x, [1, -5, 3, -4, 0][j] + i, z, 1.24);
          }
      } else if (bg === 'town' || bg === 'neon') {
        for (let i = 0; i < 22; i++) {
          const x = (i % 2 ? 1 : -1) * (10 + (i % 5) * 1.5),
            z = 4 - 2 * i,
            h = 6 + ((i * 7) % 12);
          box(x, h / 2 - 4, z, 4, h, 3.85, dark ? '#382688' : ['#ff7754', '#68ceee', '#f4bd50'][i % 3]);
          for (let j = 0; j < h - 1; j += 2)
            glow(x, j - 3, z + 1.93, 3.45, 0.66, 0.05, dark ? (i % 3 ? aqua : pink) : '#dbf7ff');
        }
      } else if (bg === 'stadium') {
        Kit.stands(box);
      } else
        for (let i = 0; i < 22; i++) {
          const x = (i % 2 ? -1 : 1) * (8 + (i % 5)),
            z = 5 - i * 2;
          if (bg === 'sugar') {
            cyl(x, 1.25, z, 0.24, 3, 0.24, white);
            ball(x, 3, z, 2.6, 2.6, 2.6, i % 3 ? pink : yellow);
          } else tree(x, 0, z, 1.5 + (i % 4) * 0.47);
        }
    }
  }
  function floor(bg, y = 0, stripesOnly = false) {
    const col =
      {
        beach: '#ffe18a',
        school: '#f8ad6e',
        kitchen: '#ffbf80',
        space: '#44338b',
        lake: '#20c6e1',
        neon: '#292366',
        sugar: '#ff91c4',
        stadium: '#5ed140',
        town: '#91aed1'
      }[bg] || '#98de45';
    if (!stripesOnly) D.ground(y, col);
    if (bg === 'school' || bg === 'kitchen' || bg === 'stadium' || bg === 'neon') {
      for (let i = -6; i <= 6; i++)
        box(
          i * 3,
          y + 0.006,
          0,
          bg === 'stadium' ? 1.45 : 0.041,
          0.01,
          54,
          bg === 'stadium' ? '#72dc53' : bg === 'neon' ? aqua : '#d5915a'
        );
    }
  }
  function flag(x, y, z) {
    cyl(x, y + 1.23, z, 0.099, 2.46, 0.099, white);
    ball(x, y + 2.5, z, 0.23, 0.23, 0.23, yellow);
    cube(x + 0.589, y + 2.05, z, 1.14, 0.66, 0.091, pink);
  }
  function title({ bg, hero, prop, intro }, t) {
    D.eye(Math.sin(t * 0.52) * 0.58, 3.7, 13, 0, 1.84, 0, 39);
    setting(bg, t);
    if (bg === 'clouds' || bg === 'space') {
      for (const i of sides) toy('cloud', i * 5.39, -0.41, 0, 4.37);
    } else floor(bg);
    const jump = 0.46 + 0.46 * Math.sin(t * 2.8);
    if (intro) return intro(D, jump, t);
    for (const i of sides) {
      const actor = i === -1 ? hero : prop,
        x = 5.47 * i;
      const board = ['cross', 'nought'].includes(actor);
      const y = 2.09 + jump * (i < 0 ? 0.854 : 0.437);
      shadow(x, 0, 4.37 - jump * 0.4);
      toy(
        actor, x, y, 0, i < 0 ? 3.71 : 3.18,
        -i * 0.55 + Math.sin(t * 1.38) * 0.32, t * 4,
        null, 0.08 * Math.sin(t * 2 + i), board ? 1.23 : 0
      );
      for (let j = 0; j < 3; j++)
        toy('coin', i * (4.37 + j * 0.93), 5.39 + 0.18 * Math.sin(j * 3 + t),
          -0.8, 0.51 + j * 0.093, t * 1.57 + j);
    }
  }
  function drawSetting(bg, t) {
    if (t === 0) D.scenery(bg, setting);
    else setting(bg, t);
  }
  Object.assign(D, { toy, tree, island, books, pencil, setting: drawSetting, floor, flag, title });
};
