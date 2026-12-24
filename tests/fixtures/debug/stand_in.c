#include <stdio.h>
#include <string.h>
#include <unistd.h>

__attribute__((noinline)) unsigned char stand_in_fn(unsigned char x) { return x + x; }

__attribute__((noinline)) int rattle_main(int waiting) {
  if (waiting) {
    puts("waiting");
    fflush(stdout);
    for (;;) sleep(1);
  }
  printf("%d\n", stand_in_fn(21));
  return 0;
}

int main(int argc, char **argv) { return rattle_main(argc > 1 && !strcmp(argv[1], "wait")); }
