// Tidal shelf, reef, gardens and the plank roads.
.const
.p2align 2
reefs: // cluster of basalt outcrops
 .short 0,0,302,0
 .short -197,-108,178,0, 194,-95,190,0
 .short 0,-189,158,0, -16,217,142,0
 .short -235,64,124,0, 253,23,153,0
 .short -147,155,132,0, 156,167,128,0
 .short -331,-48,83,0, 274,-198,73,0
 .short -189,-217,89,0, 0,342,61,0
 .short -388,168,38,0, 326,230,39,0
 .short 200,342,23,0,-177,350,37,0
 .short -322,-275,27,0, 392,-206,32,0
 .short 0,0,0,0
shelves:
 .long -20,40,0x229dbd, -19,25,0x28c6cd, -18,13,0x65e3d5
 .long -17,4,0xc8fff0, -16,0,0x246d83, -13,0,0xa67059
 .long -9,-1,0xe1915b, -6,-2,0xffc479, -5,-4,0xffe8a7
 .long -4,-12,0xb68b4b, -2,-13,0x348d68, 0,-15,0x74c970
 .long 1,-24,0x96d867, 2,-46,0xaeda69, 0,0,0

nodes: // world x,y. Node 3 is the arrival quay, 11..15 are ride docks.
 .short 0,0, 0,325, 0,210, 0,380, -112,210, 112,210
 .short -115,0, 115,0, -110,-138, 110,-138, 0,-138
 .short -191,-90, 0,-216, -170,152, 174,160, 172,-7
 .short -91,292, 91,292, -211,16, 210,78
edges:
 .byte 3,1,1,2,2,0,0,10,10,12,2,4,4,13,4,6,6,8,8,11
 .byte 8,10,10,9,9,7,7,5,5,14,5,2,7,15,6,18,7,19
 .byte 1,16,16,4,1,17,17,5,0,6,0,7,11,6,18,13,19,14,255,0
.p2align 2
foliage:
 .short -369,-65,-351,-89,-318,-139,-275,-207,-161,-240,-117,-251
 .short -57,-278,56,-279,95,-248,146,-225,202,-260,261,-246,312,-187
 .short 328,-154,368,-72,365,14,344,57,303,90,281,122,247,168
 .short 217,216,184,248,135,250,69,311,52,328,-57,322,-128,267
 .short -165,246,-205,225,-241,186,-258,150,-302,118,-329,51,-347,15
 .short -295,-58,-236,-53,-183,-34,-145,29,-139,63,-150,-159,-59,-164
 .short 66,-169,73,-201,-82,-206,56,175,-63,169,-33,184,69,88
 .short -84,-73,84,-55,136,111,152,-67,-272,29,-231,108,218,-119
 .short -387,165,324,227,-175,350,390,-206,-321,-275,0,0
lamps:
 .short -24,308,24,308,-24,233,24,233,-90,230,91,230,-94,146,95,146
 .short -97,55,97,55,-98,-40,97,-40,-91,-119,91,-119,-36,-119,36,-119
 .short -23,-183,23,-183,-175,-59,-201,53,193,43,144,-29,0,0
.text
.p2align 2
ocean:
 enter
 A x0,zmap
 I w1,SIZE
 bl _bzero
 // Water bands follow the camera with parallax.
 get w19,CY
 mov w20,#0
 mov x21,x27
1:
 sub w22,w20,w19
 asr w22,w22,#4
 add w22,w22,#22
 cmp w22,#0
 csel w22,w22,wzr,gt
 mov w0,#48
 cmp w22,w0
 csel w22,w22,w0,lt
 I w0,0x176aa2
 I w1,0x101
 add w22,w22,w22,lsl #1
 lsr w22,w22,#1
 madd w0,w1,w22,w0
 dup v0.4s,w0
 mov w1,#60
2:
 stp q0,q0,[x21],#32
 stp q0,q0,[x21],#32
 subs w1,w1,#1
 b.ne 2b
 add w20,w20,#1
 cmp w20,#600
 b.ne 1b
 // Sections at successively higher elevations form a terraced coastline.
 A x23,shelves
3:
 ldp w22,w24,[x23],#8
 ldr w25,[x23],#4
 cbz w25,6f
 A x26,reefs
4:
 ldrsh w0,[x26],#2
 ldrsh w1,[x26],#2
 ldrsh w3,[x26],#4
 cbz w3,3b
 adds w3,w3,w24
 b.le 4b
 mov w2,w22
 project w0,w1,w2
 asr w4,w3,#1
 mov w5,w25
 bl deck
 b 4b
6:
 // Surface marks are seeded in world space. Test depth at each point
 // before placing a tuft, so no tile map is needed for irregular beaches.
 mov w19,#419
 mov w20,#5200
7:
 rng w19
 lsr w23,w19,#22
 sub w23,w23,#512
 rng w19
 lsr w24,w19,#22
 sub w24,w24,#512
 mov w0,w23
 mov w1,w24
 mov w2,#3
 project w0,w1,w2
 cmp w0,#960
 b.hs 9f
 cmp w1,#600
 b.hs 9f
 mov w8,#960
 madd w8,w8,w1,w0
 ldr w8,[x27,w8,uxtw #2]
 ubfx w8,w8,#16,#8
 cmp w8,#0x74
 b.lt 9f
 cmp w8,#0xae
 b.gt 9f
 ubfx w3,w19,#12,#2
 add w3,w3,#1
 lsr w4,w3,#2
 I w5,0x81c956
 I w6,0xcde977
 tst w19,#1024
 csel w5,w5,w6,eq
 bl deck
9:
 subs w20,w20,#1
 b.ne 7b
 mov w20,#2100
 get w21,TIME
10:
 rng w19
 lsr w0,w19,#21
 sub w0,w0,#1024
 rng w19
 lsr w1,w19,#21
 sub w1,w1,#1024
 mov w2,#-14
 project w0,w1,w2
 add w3,w19,w21,lsl #2
 sine w4,w3,6
 add w0,w0,w4
 ubfx w4,w19,#15,#3
 add w3,w4,#1
 mov w4,#0
 I w5,0x43b6d6
 I w6,0x93eff1
 tst w19,#24
 csel w5,w5,w6,ne
 bl oval
 subs w20,w20,#1
 b.ne 10b
 // Inland tidal pool
 mov w19,#0
 mov w20,#12
 D 3,96,0x619f5d
 D 4,91,0xf6de8f
 D 5,86,0xa0fff0
 D 6,82,0x25d1cc
 D 7,71,0x159eba
 leave

// Each edge costs ten ticks. Paint all borders before all inlays.
roads:
 enter
 get w26,TIME
 subs w26,w26,#42
 b.le 9f
 sub sp,sp,#16
 mov w25,#0
1:
 A x19,edges
 mov w20,#0
2:
 ldrb w0,[x19],#1
 ldrb w1,[x19],#1
 cmp w0,#255
 b.eq 7f
 A x2,nodes
 add x0,x2,x0,lsl #2
 add x1,x2,x1,lsl #2
 ldrsh w21,[x0]
 ldrsh w22,[x0,#2]
 ldrsh w23,[x1]
 ldrsh w24,[x1,#2]
 sub w23,w23,w21
 sub w24,w24,w22
 str w20,[sp] // edge index
 mov w20,#0
3:
 ldr w6,[sp]
 lsl w6,w6,#5
 add w6,w6,w20
 mov w7,#10
 mul w6,w6,w7
 cmp w6,w26,lsl #5
 b.gt 6f
 mul w0,w20,w23
 mul w1,w20,w24
 add w0,w21,w0,asr #5
 add w1,w22,w1,asr #5
 mov w2,#8
 project w0,w1,w2
 cbnz w25,4f
 mov w3,#15
 mov w4,#7
 I w5,0xb37753
 bl deck
 b 5f
4:
 cmp w25,#2
 b.eq 41f
 mov w3,#13
 mov w4,#6
 I w5,0xffdf9e
 I w6,0xffd28d
 tst w20,#2
 csel w5,w5,w6,eq
 bl deck
 b 5f
41:
 tst w20,#3
 b.ne 5f
 mov w3,#2
 mov w4,#1
 I w5,0xfff6cc
 bl deck
5:
 add w20,w20,#1
 cmp w20,#32
 b.le 3b
6:
 ldr w20,[sp]
 add w20,w20,#1
 b 2b
7:
 add w25,w25,#1
 cmp w25,#3
 b.lt 1b
 add sp,sp,#16
9:
 leave

garden:
 enter
 get w26,TIME
 subs w26,w26,#312
 b.le 9f
 A x25,foliage
 mov w24,#0
1:
 ldrsh w19,[x25],#2
 ldrsh w20,[x25],#2
 cbz w19,2f
 add w24,w24,#2
 cmp w24,w26
 b.gt 2f
 D 5,16,0x448e60
 mov w0,w19
 mov w1,w20
 mov w2,#5
 mov w3,w24
 bl tree
 b 1b
2:
 cmp w26,#48
 b.lt 9f
 A x25,lamps
3:
 ldrsh w0,[x25],#2
 ldrsh w1,[x25],#2
 cbz w0,4f
 mov w2,#7
 bl lamp
 b 3b
4:
 // low timber bridge with amber rivets
 mov w19,#-16
5:
 mov w20,#-96
6:
 pole 0,0,7,18,INK,1
 pole 0,0,10,19,GOLD,0
 mov w0,w19
 mov w1,w20
 mov w2,#20
 project w0,w1,w2
 mov w3,#2
 mov w4,#1
 I w5,LEMON
 bl oval
 add w20,w20,#24
 cmp w20,#120
 b.le 6b
 mov w0,w19
 mov w1,#-96
 mov w2,#16
 mov w3,w19
 mov w4,#120
 mov w5,#16
 I w6,MILK
 mov w7,#0
 bl wire
 add w19,w19,#32
 cmp w19,#16
 b.le 5b
 cmp w26,#86
 b.lt 9f
 mov w0,#0
 mov w1,#325
 mov w2,#8
 get w8,TURN
 tbnz w8,#0,65f
 bl entrance
 b 66f
65:
 mov w19,#-28
 mov w20,#325
 pole 0,0,8,46,INK,5
 pole 0,0,8,46,CORAL,3
 mov w19,#28
 pole 0,0,8,46,INK,5
 pole 0,0,8,46,CORAL,3
 mov w0,#-28
 mov w1,#325
 mov w2,#44
 mov w3,#28
 mov w4,#325
 mov w5,#44
 I w6,HONEY
 mov w7,#3
 bl wire
66:
 mov w25,#16
7:
 add w8,w25,w25,lsl #1
 add w8,w8,#47
 cmp w26,w8
 b.lt 9f
 A x8,nodes
 add x8,x8,x25,lsl #2
 ldrsh w0,[x8]
 ldrsh w1,[x8,#2]
 mov w2,#8
 mov w3,w25
 bl stall
 add w25,w25,#1
 cmp w25,#20
 b.lt 7b
9: leave

tree:
 enter
 anchor
 mov w22,w3
 R 0,-9,2,10,0x79413f
 R -1,-9,0,10,0xe3924d
 tbz w22,#2,1f
 // Crown of a palm
 L 0,-20,-9,-26,0x125453,2
 L -9,-26,-19,-20,0x125453,2
 L -19,-20,-21,-15,0x125453,1
 L 1,-20,11,-26,0x125453,2
 L 11,-26,20,-19,0x125453,2
 L -16,-23,-9,-27,0x5cc557,1
 L -9,-27,1,-22,0x97e64c,1
 L 2,-22,10,-27,0x94e358,1
 L 11,-27,19,-21,0x44bd53,1
 L 0,-21,-7,-34,0x166953,2
 L 1,-22,9,-33,0x196a54,2
 L 0,-23,-8,-36,0x9ae852,1
 L -8,-36,-15,-35,0x9ae852,1
 L 1,-24,9,-34,0x84da53,1
 L 9,-34,15,-34,0x84da53,1
 L 0,-20,-10,-15,0x147953,2
 L 0,-20,11,-17,0x147953,2
 L -1,-21,-11,-16,0x63d848,1
 L -11,-16,-13,-10,0x4fb747,1
 L 1,-21,10,-18,0x9aec52,1
 L 10,-18,13,-11,0x5dc047,1
 O 0,-19,3,2,GOLD
 O -2,-20,1,1,HONEY
 b 3f
1:
 O 0,-18,13,11,0x16635b
 O -7,-22,9,10,0x16635b
 O 5,-26,8,12,0x16635b
 tst w22,#8
 b.ne 2f
 O 2,-20,11,9,0xcc435a
 O -7,-23,8,8,0xf56857
 O 3,-28,9,9,0xf35568
 O -1,-33,7,6,0xff9c70
 O -8,-26,6,4,0xffb071
 O 4,-25,3,3,0xffc27d
 O -4,-35,2,2,0xffedac
 b 3f
2:
 O 1,-20,11,9,0x16855d
 O -7,-23,8,8,0x3dbb56
 O 3,-28,9,9,0x33b955
 O -1,-33,7,6,0x7fdb4d
 O -8,-26,6,4,0x98e54d
 O -4,-35,3,2,0xd8ee6b
 O 6,-28,2,3,0x81dc51
3:
 O 6,0,5,2,0x25814f
 O 9,-2,2,2,MILK
 O 5,-3,2,2,HONEY
 O -7,-1,2,2,CORAL
 leave

lamp:
 enter
 anchor
 R 0,-9,1,10,INK
 R 0,-1,3,1,BLUE
 R 0,-16,3,1,INK
 O 0,-20,4,4,INK
 O 0,-20,3,3,LEMON
 O -1,-21,1,1,IVORY
 R 0,-25,1,1,INK
 leave

entrance:
 enter
 anchor
 mov w22,w19
 mov w23,#-28
1:
 add w19,w22,w23
 R 0,-16,5,16,INK
 R 0,-17,4,15,CORAL
 R -2,-17,1,15,SUNSET
 R 0,-4,6,3,BLUE
 R 0,-8,5,1,MILK
 R 0,-32,6,2,MILK
 O 0,-38,6,5,INK
 O 0,-38,5,4,LEMON
 add w23,w23,#56
 cmp w23,#28
 b.le 1b
 mov w19,w22
 L -27,-32,0,-45,INK,4
 L 27,-32,0,-45,INK,4
 L -27,-33,0,-46,HONEY,2
 L 27,-33,0,-46,HONEY,2
 R 0,-34,23,6,INK
 R 0,-34,22,5,0x136782
 O 0,-45,9,8,INK
 O 0,-45,8,7,HONEY
 L 0,-50,0,-40,IVORY,1
 L -5,-45,5,-45,IVORY,1
 sub w0,w19,#16
 sub w1,w20,#37
 A x2,welcome
 I w3,IVORY
 mov w4,#1
 bl text5
 leave
.const
welcome: .asciz "ASTRA"
.text
.p2align 2
stall:
 enter
 anchor
 mov w22,w3
 O 0,-2,26,9,0x285859
 R 0,-11,19,11,INK
 R 0,-12,18,10,GOLD
 R 0,-14,15,7,INK
 R 0,-7,20,1,MILK
 R -17,-12,1,10,HONEY
 R 17,-12,1,10,HONEY
 R 0,-2,18,1,ROSE
 O 2,-14,3,3,0xf3b57a
 R 2,-17,3,1,MILK
 R -8,-11,3,2,ICE
 R 10,-10,2,1,CORAL
 O 0,-24,25,7,INK
 R 0,-22,24,2,INK
 mov w23,#-20
1:
 add w0,w19,w23
 sub w1,w20,#24
 mov w2,w21
 mov w3,#4
 mov w4,#6
 I w5,MILK
 I w6,CORAL
 I w7,MINT
 tst w22,#1
 csel w6,w6,w7,eq
 tst w23,#8
 csel w5,w5,w6,eq
 bl oval
 add w23,w23,#8
 cmp w23,#20
 b.le 1b
 O 0,-32,17,5,INK
 O 0,-32,15,4,HONEY
 tbz w22,#1,2f
 O -5,-39,6,7,NEON
 O 5,-39,6,7,ICE
 O 0,-45,6,7,LEMON
 b 3f
2:
 O 0,-38,11,4,0xbb5933
 R 0,-40,11,1,0x469747
 O 0,-43,11,4,SUNSET
 O -2,-45,7,2,HONEY
 O 4,-44,1,0,MILK
 O -5,-44,1,0,MILK
3: leave
