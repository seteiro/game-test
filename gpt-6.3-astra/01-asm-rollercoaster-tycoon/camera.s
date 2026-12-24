.include "shared.s"
// Nearest-neighbour chase camera. Copy the visible centre before expanding
// each 4-pixel vector into adjacent 2x2 blocks. The HUD stays at 1:1.
.zerofill __DATA,__bss,crop,576000,6
.text
.p2align 2
.globl camera
camera:
 ldr w0,[x28,#ZOOM]
 cbz w0,9f
 ldr w0,[x28,#COUNT]
 cmp w0,#3
 b.lo 9f
 ldr w0,[x28,#AIR]
 cbz w0,1f
 ldp w1,w2,[x28,#FX]
 b 2f
1:
 ldr s0,[x28,#POS]
 ldr w6,[x28,#SECOND]
 cbz w6,10f
 ldr w6,[x28,#STOP2]
 cbz w6,10f
 ldr s0,[x28,#POS2]
10:
 fcvtzu w0,s0
 adrL x3,samples
 add x3,x3,x0,lsl #4
 ldp w1,w2,[x3]
2:
 sub w1,w1,#240
 sub w2,w2,#140
 mov w4,#480
 mov w5,#300
 cmp w1,#0
 csel w1,w1,wzr,gt
 cmp w1,w4
 csel w1,w1,w4,lt
 cmp w2,#0
 csel w2,w2,wzr,gt
 cmp w2,w5
 csel w2,w2,w5,lt
 mov w3,#960
 madd w1,w2,w3,w1
 add x1,x27,x1,lsl #2
 adrL x2,crop
3:
 mov w6,#60
4:
 ldp q0,q1,[x1],#32
 stp q0,q1,[x2],#32
 subs w6,w6,#1
 b.gt 4b
 add x1,x1,#1920
 subs w5,w5,#1
 b.gt 3b
 adrL x2,crop
 mov x1,x27
 mov w5,#300
5:
 mov w6,#120
 add x3,x1,#3840
6:
 ldr q0,[x2],#16
 zip1 v1.4s,v0.4s,v0.4s
 zip2 v2.4s,v0.4s,v0.4s
 stp q1,q2,[x1],#32
 stp q1,q2,[x3],#32
 subs w6,w6,#1
 b.gt 6b
 mov x1,x3
 subs w5,w5,#1
 b.gt 5b
9: ret
